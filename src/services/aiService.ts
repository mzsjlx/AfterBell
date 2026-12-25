import { missingStudents } from './taskSubmission';
import { AIConfig, AppState, ClassGroup, KnowledgePoint, MicroQuest, QuestionItem, ResourceFile, StudentProfile, Submission, TaskCategory, TaskOrigin, TaskPackage, TaskQuestion } from '../types';
import { formatDefaultDeadline, formatYMDHM } from '../utils/dateFormat';
import { checkModelPaper, circuitExamples, kinds } from './authoring';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

async function callCustomLLM(config: AIConfig, systemPrompt: string, userPrompt: string, history: ChatTurn[] = [], signal?: AbortSignal): Promise<string | null> {
  if (config.mode !== 'custom' || !config.apiKey.trim() || !config.baseUrl.trim()) {
    return null;
  }
  const endpoint = config.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  try {
    const res = await fetch(endpoint, {
      signal,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim() || 'gpt-4o-mini',
        temperature: 0.65,
        messages: [
          { role: 'system', content: systemPrompt },
          ...history.slice(-6).map(({ role, content }) => ({ role, content })),
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const personaOpeners: Record<AIConfig['persona'], string> = {
  gentle: '别着急，这个问题其实卡住了班里不少同学，我们把它拆成一小步来看：',
  concise: '直奔核心考点，按这三步抓重点：',
  mentor: '很好的追问。先别急着看结论，请顺着下面的问题反推一遍：',
};

const selfChecks: Record<string, string> = {
  'kp-kcl': '如果把一条支路的参考电流方向反过来，节点方程里的哪一项会变号？',
  'kp-thevenin': '如果保留受控源，在端口加一个测试电压，你会怎样求等效电阻？',
  'kp-node': '两个非参考节点之间只有一个理想电压源时，可以补充哪条电压关系？',
  'kp-transient': '如果换路前电容电压是 3 V，且没有冲激电流，换路后瞬间它是多少？电容电流也必须保持不变吗？',
  'kp-phasor': '如果以电压为相位参考，理想电感的电流相位角是多少？',
  'kp-resonance': '串联谐振时，电感和电容两端的电压为什么能各自很大，相加却为零？',
};

export async function generateTutorReply(
  userInput: string,
  student: Pick<StudentProfile, 'name' | 'wrongKpIds'>,
  kps: KnowledgePoint[],
  config: AIConfig,
  history?: ChatTurn[],
  courseTitle = '电路原理'
): Promise<{ reply: string; matchedKpId?: string; isLive: boolean }> {
  const wrongKps = kps.filter((k) => student.wrongKpIds.includes(k.id));
  const focusKps = wrongKps.length > 0 ? wrongKps.slice(0, 3) : kps.slice(0, 2);

  const systemPrompt = `你是大学课程《${courseTitle}》的课下AI助教（人设：${config.persona}）。
规则：
1. 使用苏格拉底启发式引导，不直接给出可直接抄袭的完整作业答案，而是分步点拨并提出1个小追问检验理解。
2. 结合当前学生（${student.name}）近期待巩固错题知识点：${focusKps.map((k) => k.title).join('、')}。
3. 语气克制、温和、严谨，220字以内，条理清晰。`;

  const live = await callCustomLLM(config, systemPrompt, userInput, history);
  if (live) {
    const matched = kps.find((k) => userInput.includes(k.title.slice(0, 3)) || userInput.includes(k.code));
    return { reply: live, matchedKpId: matched?.id, isLive: true };
  }

  await delay(650);
  if (!kps.length || courseTitle!=='电路原理') return {isLive:false,reply:'可以先用一句话说出你对这段内容的理解，再圈出支持它的两个细节。哪一点让你最不确定？'};
  const lower = userInput.toLowerCase();
  const matched = kps.find(
    (k) =>
      lower.includes(k.title.slice(0, 2).toLowerCase()) ||
      (k.id === 'kp-kcl' && (lower.includes('kcl') || lower.includes('kvl') || lower.includes('基尔霍夫') || lower.includes('参考方向') || lower.includes('功率'))) ||
      (k.id === 'kp-thevenin' && (lower.includes('戴维南') || lower.includes('诺顿') || lower.includes('受控源') || lower.includes('req') || lower.includes('等效'))) ||
      (k.id === 'kp-node' && (lower.includes('节点') || lower.includes('网孔') || lower.includes('回路') || lower.includes('无伴'))) ||
      (k.id === 'kp-transient' && (lower.includes('暂态') || lower.includes('三要素') || lower.includes('换路') || lower.includes('跃变') || lower.includes('时间常数') || lower.includes('rc') || lower.includes('rl') || lower.includes('电容') || lower.includes('电感'))) ||
      (k.id === 'kp-phasor' && (lower.includes('相量') || lower.includes('复阻抗') || lower.includes('阻抗') || lower.includes('感抗') || lower.includes('容抗') || lower.includes('正弦'))) ||
      (k.id === 'kp-resonance' && (lower.includes('谐振') || lower.includes('三相') || lower.includes('品质因数') || lower.includes('过压') || lower.includes('中线')))
  );

  const opener = personaOpeners[config.persona];

  if (matched) {
    return {
      isLive: false,
      matchedKpId: matched.id,
      reply: `${opener}

**${matched.title}**

1. **先看原理。**${matched.keyTakeaway}
2. **注意常见错误。**${matched.commonPitfall}

**试着想一想。**${selfChecks[matched.id] ?? '这道题里，你能先确定哪个量？'}`,
    };
  }

  const weak = focusKps[0];
  return {
    isLive: false,
    matchedKpId: weak?.id,
    reply: `${opener}

结合你最近的错题记录，建议重点梳理 **「${weak.title}」**。

针对你提到的「${userInput.slice(0, 26)}${userInput.length > 26 ? '…' : ''}」：
1. 先标出参考方向，再明确已知量与待求量；
2. 对照本节要点：${weak.keyTakeaway}；
3. 把你已列出的方程或半截思路发给我，我带你逐项核对，不直接吐成品答案。`,
  };
}

export async function preGradeSubmission(
  content: string,
  rubric: string[],
  assignmentTitle: string,
  config: AIConfig
): Promise<{
  aiScore: number;
  aiSummary: string;
  aiStrengths: string[];
  aiGaps: string[];
  aiFlag: Submission['aiFlag'];
  aiFlagReason?: string;
  verificationQuestion: string;
}> {
  const sys = `你是大学课程AI初审助教。根据评分标准评估学生作业，并出1道10秒能答的“验真追问”（防止直接粘贴AI答案）。严格输出JSON：{"aiScore":数字0-100,"aiSummary":"一句话总评","aiStrengths":["优点"],"aiGaps":["不足"],"aiFlag":"normal|superficial|ai_copy_risk","aiFlagReason":"若异常写原因","verificationQuestion":"基于学生内容的具体10秒追问"}`;
  const live = await callCustomLLM(config, sys, `作业：${assignmentTitle}\n评分标准：${rubric.join('；')}\n学生提交内容：${content}`);
  if (live) {
    try {
      const jsonMatch = live.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          aiScore: Math.min(100, Math.max(40, Number(parsed.aiScore) || 82)),
          aiSummary: parsed.aiSummary || 'AI 已按评分维度完成初审。',
          aiStrengths: Array.isArray(parsed.aiStrengths) ? parsed.aiStrengths : ['紧扣主题完成作答'],
          aiGaps: Array.isArray(parsed.aiGaps) ? parsed.aiGaps : ['可进一步补充反例论证'],
          aiFlag: parsed.aiFlag || 'normal',
          aiFlagReason: parsed.aiFlagReason,
          verificationQuestion: parsed.verificationQuestion || '请用一句话说明你方案中最关键的权衡取舍是什么？',
        };
      }
    } catch {
      // fall through to heuristic engine
    }
  }

  await delay(800);
  const trimmed = content.trim();
  const len = trimmed.length;
  const genericAiPhrases = ['综上所述', '总而言之', '随着现代电子技术的飞速发展', '起着至关重要的作用', '一方面', '另一方面'];
  const genericHitCount = genericAiPhrases.filter((p) => trimmed.includes(p)).length;

  if (len < 45) {
    return {
      aiScore: 62,
      aiSummary: '字数偏少，仅给出了结论，缺少推导过程与具体案例支撑。',
      aiStrengths: ['方向基本正确，抓住了基础概念'],
      aiGaps: ['未展开关键步骤推导', '缺少反例或局限性说明'],
      aiFlag: 'superficial',
      aiFlagReason: '内容过短（不足 45 字），建议补充思考过程后复核',
      verificationQuestion: '如果把该电路中的电阻或电容参数扩大一倍，关键节点电压或时间常数会如何变化？',
    };
  }

  if (genericHitCount >= 3) {
    return {
      aiScore: 71,
      aiSummary: '行文结构工整但套话密度偏高，缺少结合本课具体电路参数的个人推导。',
      aiStrengths: ['覆盖了题目中的基本分析维度'],
      aiGaps: ['推导空泛，未引用本课具体元件参数或边界条件'],
      aiFlag: 'ai_copy_risk',
      aiFlagReason: '检测到高频模板化连接词，疑似直接粘贴通用大模型输出，已触发10秒验真追问',
      verificationQuestion: '请不看原文，用自己的大白话解释一下你刚才推导中最关键的一步物理依据。',
    };
  }

  const score = Math.min(95, 78 + Math.floor(Math.min(len, 240) / 18));
  return {
    aiScore: score,
    aiSummary: '逻辑层次清晰，准确命中核心电路原理，展现了独立的思考过程。',
    aiStrengths: ['结合课程核心原理展开分析', '条理明确，有具体的推导与例证支撑'],
    aiGaps: ['若能补充一条边界条件或极端工况校验，分析会更严谨'],
    aiFlag: 'normal',
    verificationQuestion: `你在回答中重点提到了「${trimmed.slice(0, 16)}…」，如果用一句话概括它的核心物理意义，你会怎么说？`,
  };
}

export async function evaluateVerificationAnswer(
  answer: string,
  config: AIConfig
): Promise<{ passed: boolean; feedback: string }> {
  const live = await callCustomLLM(
    config,
    '判断学生对10秒验真追问的回答是否体现真实理解（不是敷衍乱打）。返回JSON：{"passed":true/false,"feedback":"35字内简评"}',
    answer
  );
  if (live) {
    try {
      const m = live.match(/\{[\s\S]*\}/);
      if (m) {
        const parsed = JSON.parse(m[0]);
        return { passed: Boolean(parsed.passed), feedback: parsed.feedback || '理解到位，验真通过！' };
      }
    } catch {
      // fallback
    }
  }
  await delay(500);
  const clean = answer.trim();
  if (clean.length < 8 || /^(不知道|随便|123|aaa|好的|哈哈)+$/i.test(clean)) {
    return {
      passed: false,
      feedback: '回答太简略啦，试着用一句话说出你自己的判断依据（至少 10 个字），再点一次即可通关。',
    };
  }
  return {
    passed: true,
    feedback: '表述贴切且抓住了核心物理逻辑，验真已通过，进度已同步更新。',
  };
}

export async function generateLifesaverGuide(
  student: StudentProfile,
  kps: KnowledgePoint[],
  config: AIConfig
): Promise<string> {
  const wrongList = kps.filter((k) => student.wrongKpIds.includes(k.id));
  const focusKps = wrongList.length > 0 ? wrongList.slice(0, 3) : kps.slice(0, 3);

  const live = await callCustomLLM(
    config,
    '你是大学《电路原理》考前复习规划师，输出一份极简、15分钟可读完的个人考前急救清单（不超过280字）。',
    `学生：${student.name}。近期错题集中的知识点：${focusKps
      .map((w) => `${w.title}（易错：${w.commonPitfall}）`)
      .join('；')}`
  );
  if (live) return live;

  await delay(650);
  return `### ${student.name} · 专属考前急救单

${focusKps
  .map(
    (item, idx) => `${idx + 1}. **${item.title}**
   - 核心要点：${item.keyTakeaway}
   - 高频避坑：${item.commonPitfall}`
  )
  .join('\n\n')}

> 建议顺序：先做完对应的课后微测，再对照同问广场里的高频困惑复述一遍推导步骤。`;
}

export async function generateMicroQuestsFromNotes(
  notes: string,
  kp: KnowledgePoint,
  config: AIConfig
): Promise<MicroQuest[]> {
  const sys = `根据大学老师输入的讲义要点，生成2道高质量课后3分钟微闯关单选题，严格输出JSON数组：[{"title":"简短标题","question":"题干","options":["A...","B...","C...","D..."],"correctIndex":0,"explanation":"简明解析"}]`;
  const live = await callCustomLLM(config, sys, `知识点：${kp.title}\n老师讲义片段：${notes}`);
  if (live) {
    try {
      const m = live.match(/\[[\s\S]*\]/);
      if (m) {
        const arr = JSON.parse(m[0]);
        if (Array.isArray(arr) && arr.length > 0) {
          return arr.slice(0, 2).map((item, idx) => ({
            id: `mq-ai-${Date.now()}-${idx}`,
            code: '',
            kpId: kp.id,
            realm: kp.realm,
            title: item.title || `${kp.title}微测`,
            durationMin: 2,
            xpReward: 15,
            question: item.question,
            options: item.options,
            correctIndex: Number(item.correctIndex) || 0,
            explanation: item.explanation || kp.keyTakeaway,
            isTeacherPublished: true,
          }));
        }
      }
    } catch {
      // fallback
    }
  }

  await delay(650);
  const snippet = notes.trim().slice(0, 28) || kp.summary.slice(0, 28);
  return [
    {
      id: `mq-ai-${Date.now()}-1`,
      code: '',
      kpId: kp.id,
      realm: kp.realm,
      title: `${kp.title}概念辨析`,
      durationMin: 2,
      xpReward: 15,
      question: `结合讲义要点（“${snippet}…”），关于「${kp.title}」判断最准确的是？`,
      options: [
        kp.keyTakeaway,
        '可忽略参考方向与元件耦合条件直接代入公式',
        '该结论仅在纯电阻直流条件下成立',
        '无需校验等效前提即可直接套用',
      ],
      correctIndex: 0,
      explanation: `核心要点：${kp.keyTakeaway}`,
      isTeacherPublished: true,
    },
    {
      id: `mq-ai-${Date.now()}-2`,
      code: '',
      kpId: kp.id,
      realm: kp.realm,
      title: `${kp.title}易错边界排查`,
      durationMin: 2,
      xpReward: 20,
      question: `课下习题中，针对「${kp.title}」最需防范的误区是？`,
      options: [
        '忽略适用边界，直接套用表面特征',
        kp.commonPitfall,
        '未区分稳态与暂态响应条件',
        '以上均需警惕，核心在于先验证电路前提假设',
      ],
      correctIndex: 3,
      explanation: '先核对电路前提与边界条件，可规避绝大多数推导失误。',
      isTeacherPublished: true,
    },
  ];
}

export async function generateClusterReplyDraft(
  question: QuestionItem,
  kp: KnowledgePoint | undefined,
  config: AIConfig
): Promise<string> {
  const live = await callCustomLLM(
    config,
    '你是大学任课老师，请针对学生集中反映的共性困惑，拟写一段温和、精准、可直接群发给所有“同问”学生的统一答复（150字以内）。',
    `共性主题：${question.clusterTitle}\n代表问题：${question.content}\n对应知识点：${kp?.title || ''} (${kp?.keyTakeaway || ''})`
  );
  if (live) return live;

  await delay(600);
  return `各位点过「同问」的同学：大家集中卡在「${question.clusterTitle}」非常正常。记住一个三步判断法：① 先确认前提条件（${kp?.keyTakeaway || '核心定义'}）；② 避开高频误区（${kp?.commonPitfall || '避免机械套用'}）；③ 试着用一个极小样本手推一遍，就能彻底打通。若仍有疑问，可直接点下方“还是有点懵”告诉我具体卡在哪一步。`;
}

export async function generateTeacherReport(
  reportType: 'mastery' | 'support' | 'grades',
  state: AppState
): Promise<string> {
  const { students, knowledgePoints, submissions, questions, opsConfig, aiConfig } = state;
  const avgGrade = Math.round(students.reduce((s, st) => s + st.predictedGrade, 0) / students.length);
  const avgTask = Math.round(students.reduce((s, st) => s + st.taskCompletionRate, 0) / students.length);
  const atRisk = students.filter((s) => s.riskLevel !== 'safe');
  const pendingReview = submissions.filter((s) => s.status === 'pending_review').length;

  const kpAverages = knowledgePoints.map((kp) => {
    const avg = Math.round(students.reduce((s, st) => s + (st.mastery[kp.id] ?? 0), 0) / students.length);
    return { kp, avg };
  });
  const weakestKp = [...kpAverages].sort((a, b) => a.avg - b.avg)[0];

  const promptSummary = `课程：${opsConfig.courseTitle}（${opsConfig.semester}），学生总数${students.length}人，平均平时表现${avgGrade}分，课下任务平均完成率${avgTask}%，薄弱知识点：${weakestKp.kp.title}(${weakestKp.avg}%)，预警学生：${atRisk.map((s) => `${s.name}(${s.predictedGrade}分)`).join('、')}`;

  if (aiConfig.mode === 'custom' && aiConfig.apiKey.trim()) {
    const titleMap = {
      mastery: '班级学情达成度与教学改进分析报告',
      support: '学困生与高危预警精准帮扶过程台账',
      grades: '课程过程性评价与平时分构成说明',
    };
    const live = await callCustomLLM(
      aiConfig,
      `你是高校教研督导助手，请根据真实课堂数据撰写规范、克制、可直接提交教务处的《${titleMap[reportType]}》（Markdown格式，结构清晰）。`,
      promptSummary
    );
    if (live) return live;
  }

  await delay(650);
  const today = new Date().toLocaleDateString('zh-CN');

  if (reportType === 'mastery') {
    const kpWrongStats = knowledgePoints.map((kp) => ({
      kp,
      wrongCount: students.filter((st) => st.wrongKpIds.includes(kp.id)).length,
    }));
    const topWrong = [...kpWrongStats].sort((a, b) => b.wrongCount - a.wrongCount)[0];

    return `# 《${opsConfig.courseTitle}》班级错题与学情分析报告
**学期**：${opsConfig.semester} ｜ **主讲教师**：${opsConfig.teacherName} ｜ **生成日期**：${today}

---

### 一、 课下研学核心数据概览
- **在读学生**：${students.length} 人（重点关注 ${students.filter((s) => s.riskLevel === 'high_risk').length} 人）
- **作业初审进度**：共收到 ${submissions.length} 份作业（待人工复核 ${pendingReview} 份）
- **同问答疑汇总**：共聚类 ${questions.length} 条课下高频困惑

### 二、 各知识点做错人数统计
${kpWrongStats.map((item) => `- **${item.kp.title}**：**${item.wrongCount} 人** 做错 ${item.wrongCount >= 4 ? '（全班高频错点，建议复讲）' : ''}`).join('\n')}

### 三、 下阶段教学建议
1. **重点复盘模块**：当前做错人数最多的是 **「${topWrong.kp.title}」**（${topWrong.wrongCount} 人做错），主要误区：*${topWrong.kp.commonPitfall}*。
2. **资料与练习跟进**：已在课程资料库挂载对应解析讲义，并定向开放课后微测巩固。`;
  }

  if (reportType === 'support') {
    return `# 重点关注学生帮扶过程台账
**课程**：${opsConfig.courseTitle}（${opsConfig.semester}） ｜ **导出日期**：${today}

---

| 学号 | 姓名 | 专业 | 做错模块数 | 已提醒次数 | 错题集中点与跟进备注 |
| :--- | :--- | :--- | :--- | :--- | :--- |
${atRisk
  .map((st) => {
    const wrongTitles = st.wrongKpIds
      .map((id) => knowledgePoints.find((k) => k.id === id)?.title || id)
      .join('、') || '暂无';
    const latestNote = st.privateNotes[0]?.text || '已纳入本周课后跟进名单';
    return `| ${st.studentNo} | ${st.name} | ${st.major} | ${st.wrongKpIds.length} 处 | ${st.nudgeCount} 次 | 错点：${wrongTitles}；备注：${latestNote} |`;
  })
  .join('\n')}`;
  }

  return `# 课程过程记录汇总
**课程**：${opsConfig.courseTitle}

| 学号 | 姓名 | 专业 | 做错模块数 | 已交作业 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
${students
  .map(
    (s) =>
      `| ${s.studentNo} | ${s.name} | ${s.major} | ${s.wrongKpIds.length} 处 | ${s.submittedCount} 份 | ${
        s.riskLevel === 'safe' ? '稳健' : s.riskLevel === 'watch' ? '建议跟进' : '重点关注'
      } |`
  )
  .join('\n')}`;
}

export async function generateTeacherCopilotReply(
  prompt: string,
  state: AppState,
  materialId?: string,
  history?: ChatTurn[]
): Promise<{ reply: string; suggestedTitle: string; suggestedKpId?: string; isLive: boolean }> {
  const { students, knowledgePoints, submissions, questions, resources, aiConfig, opsConfig } = state;

  const kpStats = knowledgePoints
    .map((kp) => ({
      kp,
      wrongStudents: students.filter((st) => st.wrongKpIds.includes(kp.id)),
    }))
    .sort((a, b) => b.wrongStudents.length - a.wrongStudents.length);

  const mountedRes = resources.filter((r) => r.mountedToAI);
  const material = mountedRes.find(r => r.id === materialId);
  const pendingSubs = submissions.filter((s) => s.status === 'pending_review');
  const flaggedSubs = pendingSubs.filter((s) => s.aiFlag !== 'normal');
  const unverifiedSubs = submissions.filter((s) => !s.verificationPassed);
  const unresolvedQs = questions.filter((q) => !q.officialReply || q.studentConfirmed === 'still_confused');

  const top1 = kpStats[0];
  const top2 = kpStats[1];

  // Keep the roster deterministic and within the selected class even when a model is configured.
  if (/未完成|未交|缺交/.test(prompt) && !material) {
    const tasks = state.taskPackages.filter((p) =>
      state.classes.some((c) => c.id === p.classId) && (!p.courseName || p.courseName === opsConfig.courseTitle)
    );
    const lines = tasks.map((pkg) => {
      const cls = state.classes.find((c) => c.id === pkg.classId)!;
      const missing = missingStudents(pkg, students);
      return '**' + cls.name + ' · ' + pkg.title + '**\n' +
        (missing.length ? '未交 ' + missing.length + ' 人　' + missing.map((s) => s.name).join('、') : '已全部提交');
    });
    return {
      isLive: false, suggestedTitle: '作业提交情况.md', suggestedKpId: top1?.kp.id,
      reply: lines.length ? lines.join('\n\n') : '当前范围内还没有已发放的作业。',
    };
  }

  const contextBrief = [
    ...(material ? [`指定参考资料《${material.name}》\n${(material.textContent || material.summary).slice(0, 12000)}`] : []),
    `课程：${opsConfig.courseTitle}（主讲：${opsConfig.teacherName}），在读 ${students.length} 人。`,
    `各知识点做错人数：${kpStats.map((x) => `${x.kp.title} ${x.wrongStudents.length}人`).join('、')}。`,
    `已挂载AI资料库文件（${mountedRes.length}份）：${mountedRes.map((r) => r.name).join('；') || '暂无'}。`,
    `待审作业 ${pendingSubs.length} 份（需重点关注 ${flaggedSubs.length} 份，未通过验真 ${unverifiedSubs.length} 份）；待处理高频答疑 ${unresolvedQs.length} 条。`,
  ].join('\n');

  const live = await callCustomLLM(
    aiConfig,
    `你是高校《${opsConfig.courseTitle}》教师端AI教研助教。规则：
1. 严格基于真实班级错题人数、资料库文件与答疑数据给出可执行建议；
2. 严禁虚构单个学生的“掌握度百分比”或分数，只用人数、份数、错题模块数等客观计数；
3. 语气克制、专业、条理清晰，控制在320字以内。不要编造界面按钮或声称已执行发送操作。`,
    `【当前教学数据】\n${contextBrief}\n\n【教师提问】\n${prompt}`,
    history
  );

  if (live) {
    return {
      reply: live,
      suggestedTitle: `AI教研纪要_${prompt.slice(0, 12).replace(/\s+/g, '')}.md`,
      suggestedKpId: top1?.kp.id,
      isLive: true,
    };
  }

  await delay(550);
  const q = prompt.trim();

  const task = q.match(/(?:生成|提炼)(教案|课件大纲|课件提纲|习题|实验指导书)$/)?.[1];
  if (material && task) {
    const excerpt = material.textContent || material.summary || material.name;
    const steps = task === '习题'
      ? ['基础题：从材料中选择一个关键结论，写出结论成立的条件。', '应用题：改变示例中的一个条件，预测结果并说明理由。', '评价要点：条件陈述完整，推理与原件对应，结果可验证。']
      : task === '实验指导书'
      ? ['实验目标：从材料中选取一个可观测的结论，写出验证方法。', '准备与步骤：按原材料核对器材、连接和量程；记录初始条件，重复测量并整理数据。', '实验记录：分别填写预测值、测量值、单位与误差来源。', '讨论：哪些现象支持预测？列出一项改进。']
      : task.startsWith('课件')
      ? ['导入：提出本节课要解决的问题。', '原件导读：呈现下列材料要点，让学生先独立解释。', '例题：用一个实例检验关键步骤。', '课堂练习：比较两种解法并说明差异。']
      : ['教学目标：学生能用自己的语言解释材料中的核心原理。', '课前：阅读材料并标记疑问。', '课中：围绕材料要点安排一次预测、验证与讨论。', '课后：提交步骤说明与一个待验证的问题。'];
    return { reply: `《${material.name}》${task}草案\n\n材料要点：${excerpt.slice(0, 900)}\n\n${steps.join('\n')}`,
      suggestedTitle: material.name + '·' + task + '.md', suggestedKpId: material.kpId, isLive: false };
  }

  if (!top1 || !top2) {
    const reply = top1
      ? '**' + top1.kp.title + '**　' + top1.wrongStudents.length + ' 人做错。\n\n' + top1.kp.keyTakeaway
      : '本课程还没有关联知识点，可以先选一份课程资料。';
    return { isLive: false, suggestedTitle: '课堂复讲.md', suggestedKpId: top1?.kp.id, reply };
  }

  if (q.includes('分层') || q.includes('名单') || q.includes('跟进') || q.includes('学生')) {
    const high = students.filter((s) => s.wrongKpIds.length >= 3);
    const mid = students.filter((s) => s.wrongKpIds.length >= 1 && s.wrongKpIds.length <= 2);
    const clear = students.filter((s) => s.wrongKpIds.length === 0);
    return {
      isLive: false,
      suggestedTitle: '分层课后跟进建议名单.md',
      suggestedKpId: top1?.kp.id,
      reply: `已按班级当前错题模块数量完成分层梳理（共 ${students.length} 人）：

1. **优先一对一跟进（错点 ≥ 3 处，共 ${high.length} 人）**
   - 涉及同学：${high.map((s) => `${s.name}（${s.wrongKpIds.length} 处错点）`).join('、') || '暂无'}
   - 建议动作：先从「${top1.kp.title}」与「${top2.kp.title}」切入，推送 2 题基础步骤拆解微测，并在消息中心定向留一句复习提示。

2. **定向巩固组（错点 1–2 处，共 ${mid.length} 人）**
   - 涉及同学：${mid.map((s) => s.name).join('、') || '暂无'}
   - 建议动作：无需集中补课，引导其查阅资料库已挂载的 ${mountedRes.length} 份课件例题即可。

3. **稳健拓展组（暂无错点，共 ${clear.length} 人）**
   - 涉及同学：${clear.map((s) => s.name).join('、') || '暂无'}
   - 建议动作：可安排一道变式练习，请学生解释条件变化后原结论是否仍然成立。`,
    };
  }

  if (q.includes('作业') || q.includes('初审') || q.includes('验真') || q.includes('讲评')) {
    return {
      isLive: false,
      suggestedTitle: '课后作业共性讲评要点.md',
      suggestedKpId: top1?.kp.id,
      reply: `基于当前 ${submissions.length} 份已提交作业（待审 ${pendingSubs.length} 份），为您汇总 5 分钟讲评要点：

1. **过程完整性提醒（${flaggedSubs.length} 份触发预警）**
   - 现状：存在套话偏多（模板预警）或仅写结论未列方程（内容偏短）的情况。
   - 讲评话术：「电路推导不看辞藻，只看参考方向标注、方程依据与换路边界校验三步是否闭环。」

2. **验真核对（${unverifiedSubs.length} 份尚未通过验真）**
   - 建议课后请相关同学口头或文字复述：把元件参数放大一倍后，关键节点电压或时间常数如何变化。

3. **减负操作建议**
   - 在「作业批阅」里核对初审结果后，优先处理 ${flaggedSubs.length} 份预警稿件的逐条批注。`,
    };
  }

  if (q.includes('课件') || q.includes('资料') || q.includes('辅导') || q.includes('方案')) {
    return {
      isLive: false,
      suggestedTitle: '资料库联动课下辅导方案.md',
      suggestedKpId: top1?.kp.id,
      reply: `当前已为 AI 助教挂载资料库文件 **${mountedRes.length} 份**（${mountedRes.map((r) => `《${r.name}》`).join('、') || '暂未挂载'}），为您拟定 15 分钟课下辅导方案：

1. **资料定向引用（前 5 分钟）**
   - 针对高频错点「${top1.kp.title}」（${top1.wrongStudents.length} 人做错），直接定位讲义中的核心边界：${top1.kp.keyTakeaway}。

2. **高频避坑对照（中间 6 分钟）**
   - 将「${top2.kp.title}」（${top2.wrongStudents.length} 人做错）的典型失误（${top2.kp.commonPitfall}）做成正反两栏对比板书。

3. **随堂闭环检验（最后 4 分钟）**
   - 可以从「我的资料」选择对应讲义，出两道练习题，检查后再发放给班级。`,
    };
  }

  const matchedKp = kpStats.find(
    (item) =>
      q.includes(item.kp.title.slice(0, 2)) ||
      (item.kp.id === 'kp-thevenin' && q.includes('戴维南')) ||
      (item.kp.id === 'kp-transient' && (q.includes('暂态') || q.includes('三要素') || q.includes('换路'))) ||
      (item.kp.id === 'kp-node' && (q.includes('节点') || q.includes('网孔'))) ||
      (item.kp.id === 'kp-phasor' && (q.includes('相量') || q.includes('正弦'))) ||
      (item.kp.id === 'kp-resonance' && (q.includes('谐振') || q.includes('三相'))) ||
      (item.kp.id === 'kp-kcl' && (q.includes('基尔霍夫') || q.includes('kcl') || q.includes('kvl')))
  );

  if (matchedKp) {
    return {
      isLive: false,
      suggestedTitle: `${matchedKp.kp.title}_课后复讲提纲.md`,
      suggestedKpId: matchedKp.kp.id,
      reply: `已为您整理 **「${matchedKp.kp.title}」** 的课后复讲提纲（当前全班 **${matchedKp.wrongStudents.length} 人** 做错${matchedKp.wrongStudents.length > 0 ? `：${matchedKp.wrongStudents.map((s) => s.name).join('、')}` : ''}）：

1. **核心讲透点**
   - ${matchedKp.kp.keyTakeaway}

2. **重点拆解误区**
   - ${matchedKp.kp.commonPitfall}

3. **课后巩固建议**
   - 课堂用 5 分钟拆解一道例题，标出关键前提。课后换一个条件，让学生独立判断。`,
    };
  }

  return {
    isLive: false,
    suggestedTitle: '本周高频错点与复讲提纲.md',
    suggestedKpId: top1?.kp.id,
    reply: `按 **${students.length} 名学生** 的错题记录，建议先看这两个知识点。

**${top1.kp.title}**　${top1.wrongStudents.length} 人做错
${top1.kp.keyTakeaway}

**${top2.kp.title}**　${top2.wrongStudents.length} 人做错
${top2.kp.commonPitfall}

待跟进的同问还有 **${unresolvedQs.length} 条**。可以请学生先说出解题依据，再用一个变式检验理解。`,
  };
}

export async function generateTeacherDiagnosisBrief(
  kind: 'reteach' | 'grouping' | 'homework',
  state: AppState
): Promise<{ title: string; content: string; kpId?: string }> {
  const promptMap = {
    reteach: '梳理本周高频错点与下节 10 分钟复讲提纲',
    grouping: '按错点数生成分层课后跟进名单',
    homework: '针对作业预警与未验真情况起草讲评话术',
  };
  const titleMap = {
    reteach: '高频错点 10 分钟复讲提纲.md',
    grouping: '班级分层课后跟进清单.md',
    homework: '作业共性讲评脚本.md',
  };
  const res = await generateTeacherCopilotReply(promptMap[kind], state);
  return {
    title: titleMap[kind],
    content: res.reply,
    kpId: res.suggestedKpId,
  };
}

export async function generateClassQuestionsFromMaterials(params: {
  classGroup: ClassGroup;
  materials: ResourceFile[];
  lessonNote?: string;
  count: number;
  knowledgePoints: KnowledgePoint[];
  config: AIConfig;
}): Promise<MicroQuest[]> {
  const { classGroup, materials, lessonNote, count, knowledgePoints, config } = params;
  const safeCount = Math.max(1, Math.min(4, count));
  const pickedMaterials = materials.length > 0 ? materials : [];
  const materialBrief = pickedMaterials
    .map((m) => `《${m.name}》（${m.chapter}·${m.fileType}）：${m.summary}`)
    .join('\n');

  const sys = `你是高校《电路原理》课后智能出题助教。根据老师本堂课使用的课件/教材/实验资料与随堂补充，为「${classGroup.name}」生成 ${safeCount} 道高质量课后单选题，严格输出 JSON 数组：[{"title":"简短标题","question":"题干","options":["A...","B...","C...","D..."],"correctIndex":0,"explanation":"解析","sourceMaterialName":"来源资料名"}]`;
  const userMsg = `班级：${classGroup.name}（${classGroup.nextLesson}）\n所选资料：\n${materialBrief || '本节核心教材与讲义'}\n随堂补充：${lessonNote?.trim() || '结合本堂核心重难点巩固'}`;

  const live = await callCustomLLM(config, sys, userMsg);
  if (live) {
    try {
      const m = live.match(/\[[\s\S]*\]/);
      if (m) {
        const arr = JSON.parse(m[0]);
        if (Array.isArray(arr) && arr.length > 0) {
          return arr.slice(0, safeCount).map((item, idx) => {
            const mat = pickedMaterials[idx % Math.max(1, pickedMaterials.length)];
            const kp = knowledgePoints.find((k) => k.id === mat?.kpId) || knowledgePoints[0];
            return {
              id: `mq-class-${Date.now()}-${idx}`,
              code: `AI-${String(idx + 1).padStart(2, '0')}`,
              kpId: kp.id,
              realm: kp.realm,
              title: item.title || `${kp.shortLabel}课后巩固`,
              durationMin: 2,
              xpReward: 20,
              question: item.question,
              options: Array.isArray(item.options) && item.options.length >= 2 ? item.options : [kp.keyTakeaway, '直接忽略参考方向', '仅适用于纯直流网络', '无需校验边界条件'],
              correctIndex: Math.min(3, Math.max(0, Number(item.correctIndex) || 0)),
              explanation: item.explanation || kp.keyTakeaway,
              completed: false,
              isTeacherPublished: true,
              targetClassId: classGroup.id,
              sourceMaterialName: item.sourceMaterialName || mat?.name || '本节课程教材',
              publishedAt: formatYMDHM(),
            };
          });
        }
      }
    } catch {
      // fall through to built-in curated bank
    }
  }

  await delay(900);

  const curatedBank: Record<
    string,
    { title: string; question: string; options: string[]; correctIndex: number; explanation: string }[]
  > = {
    'kp-transient': [
      {
        title: '换路定则与初始值判定',
        question: '一阶 RC 串联电路原处于稳态，换路瞬间回路无冲激电流，一定连续不变的物理量是？',
        options: ['电容两端电压 uC(0+)', '流过电容的电流 iC(0+)', '电阻两端电压 uR(0+)', '激励源瞬时输出功率'],
        correctIndex: 0,
        explanation: '有限电流下电容电荷不能突变，因此换路瞬间电容电压连续，而电容电流和电阻电压均可能跃变。',
      },
      {
        title: '示波器 63.2% 测点与时间常数',
        question: '在零状态 RC 阶跃响应实验中，稳态电容电压为 5V，示波器测得上升到 3.16V 用时 1.04ms，则实测时间常数约为？',
        options: ['0.52ms', '1.04ms', '2.08ms', '3.16ms'],
        correctIndex: 1,
        explanation: '零状态阶跃响应在一个时间常数时达到稳态值的 63.2%（即 3.16V），对应时刻即为实测时间常数 1.04ms。',
      },
      {
        title: '三要素法等效电阻求法',
        question: '利用三要素法求换路后一阶电路的时间常数时，计算端口等效电阻应基于？',
        options: ['换路前电路且保留独立源', '换路后电路，将全部独立源置零后从电容端口看入', '换路后电路且将受控源一并置零', '直接取电路中所有电阻串联之和'],
        correctIndex: 1,
        explanation: '时间常数由换路后的无源网络决定，含受控源时须保留受控源并用外加电源法求端口等效电阻。',
      },
    ],
    'kp-thevenin': [
      {
        title: '含受控源戴维南等效电阻',
        question: '求含受控源线性单口网络的戴维南等效电阻时，正确的标准步骤是？',
        options: ['独立源与受控源全部置零后做串并联化简', '独立源置零并保留受控源，在端口外加测试电源求电压电流比', '直接把受控源当开路处理', '只需用开路电压除以电阻之和'],
        correctIndex: 1,
        explanation: '受控源表征电路内部耦合关系不可置零；应将独立源置零后外加测试激励求端口伏安比。',
      },
      {
        title: '戴维南等效电路最大功率传输',
        question: '已知单口网络戴维南开路电压为 12V、等效电阻为 4Ω，外接可变负载获得最大功率时，负载阻值与最大功率分别为？',
        options: ['4Ω，9W', '4Ω，36W', '2Ω，18W', '8Ω，9W'],
        correctIndex: 0,
        explanation: '匹配条件为负载电阻等于等效电阻 4Ω，此时最大功率为 9W。',
      },
    ],
    'kp-phasor': [
      {
        title: 'RLC 串联支路复阻抗模',
        question: '正弦稳态串联支路含电阻 6Ω、感抗 11Ω、容抗 3Ω，该支路总复阻抗的模为？',
        options: ['20Ω', '14Ω', '10Ω', '8Ω'],
        correctIndex: 2,
        explanation: '净电抗为 8Ω，按矢量合成总阻抗模为 10Ω，不能直接代数相加。',
      },
      {
        title: '正弦相量相位超前滞后判定',
        question: '在正弦稳态电路中，若端口复阻抗角为 -36.9°，则端口电流相对端口电压的相位关系为？',
        options: ['电流超前电压 36.9°，呈容性', '电流滞后电压 36.9°，呈感性', '电流与电压同相，呈纯阻性', '电流滞后电压 90°'],
        correctIndex: 0,
        explanation: '阻抗角小于零说明电压滞后电流，即电流超前电压 36.9°，电路呈容性。',
      },
    ],
    'kp-resonance': [
      {
        title: '串联谐振感容过压特性',
        question: 'RLC 串联电路在谐振频率下工作，品质因数为 8、电源电压有效值 10V，此时电感与电容两端电压有效值均为？',
        options: ['10V，且二者同相叠加', '80V，且二者反相抵消', '1.25V，且相互垂直', '40V，总阻抗达到最大'],
        correctIndex: 1,
        explanation: '串联谐振时电感与电容端电压均为电源电压的品质因数倍（80V），且反相抵消。',
      },
    ],
    'kp-node': [
      {
        title: '无伴理想电压源节点法策略',
        question: '使用节点电压法分析仅含一个无伴理想电压源的电路时，最简洁高效的建模方式是？',
        options: ['选取该理想电压源的一端作为参考节点', '直接把该电压源替换成短路导线', '将所有互电导均取正号简化计算', '忽略该支路电流约束'],
        correctIndex: 0,
        explanation: '取无伴理想电压源一端作参考点后，另一端节点电压直接已知，减少未知数且无需额外引入支路电流变量。',
      },
    ],
    'kp-kcl': [
      {
        title: '关联参考方向下的功率正负',
        question: '某二端元件采用关联参考方向，已知 u = 6 V、i = -1.5 A，则该元件的实际功率状态为？',
        options: ['吸收 9 W 功率', '发出 9 W 功率', '不吸收也不发出功率', '无法确定方向'],
        correctIndex: 1,
        explanation: '关联参考方向下 p = u · i = -9 W < 0，负号表示元件实际对外发出 9 W 功率。',
      },
    ],
  };

  const results: MicroQuest[] = [];
  const usedTitles = new Set<string>();
  const noteHint = lessonNote?.trim();

  for (let i = 0; i < safeCount; i++) {
    const mat = pickedMaterials.length > 0 ? pickedMaterials[i % pickedMaterials.length] : undefined;
    const kp =
      knowledgePoints.find((k) => k.id === mat?.kpId) ||
      knowledgePoints[i % Math.max(1, knowledgePoints.length)];
    const pool = curatedBank[kp.id] || [];
    const candidate = pool.find((item) => !usedTitles.has(item.title));

    if (candidate) {
      usedTitles.add(candidate.title);
      results.push({
        id: `mq-class-${Date.now()}-${i}`,
        code: `AI-${String(i + 1).padStart(2, '0')}`,
        kpId: kp.id,
        realm: kp.realm,
        title: candidate.title,
        durationMin: 2,
        xpReward: 20,
        question:
          i === 0 && noteHint
            ? `结合本堂重点「${noteHint.slice(0, 22)}${noteHint.length > 22 ? '…' : ''}」：${candidate.question}`
            : candidate.question,
        options: candidate.options,
        correctIndex: candidate.correctIndex,
        explanation: candidate.explanation,
        completed: false,
        isTeacherPublished: true,
        targetClassId: classGroup.id,
        sourceMaterialName: mat?.name || `${kp.chapter}教材讲义`,
        publishedAt: formatYMDHM(),
      });
    } else {
      const title = `${kp.shortLabel}随堂辨析 ${i + 1}`;
      usedTitles.add(title);
      results.push({
        id: `mq-class-${Date.now()}-${i}`,
        code: `AI-${String(i + 1).padStart(2, '0')}`,
        kpId: kp.id,
        realm: kp.realm,
        title,
        durationMin: 2,
        xpReward: 20,
        question: `依据《${mat?.name || kp.title}》${noteHint ? `与随堂要点（${noteHint.slice(0, 18)}）` : ''}，关于「${kp.title}」最准确的表述是？`,
        options: [
          kp.keyTakeaway,
          `可直接跳过条件检查：${kp.commonPitfall.slice(0, 26)}`,
          '仅在纯直流阻性回路中才成立',
          '所有支路参数均可直接做标量相加',
        ],
        correctIndex: 0,
        explanation: `依据教材核心结论：${kp.keyTakeaway}；易错避坑：${kp.commonPitfall}`,
        completed: false,
        isTeacherPublished: true,
        targetClassId: classGroup.id,
        sourceMaterialName: mat?.name || `${kp.chapter}课程教材`,
        publishedAt: formatYMDHM(),
      });
    }
  }

  return results;
}

export async function generateTaskPackageFromMaterial(params: {
  authoring?: TaskPackage['questionSource'];
  signal?: AbortSignal;
  classGroup: ClassGroup;
  materials: ResourceFile[];
  courseName?: string;
  category: TaskCategory;
  taskOrigin?: TaskOrigin;
  lessonTitle?: string;
  title?: string;
  deadline: string;
  durationLabel?: string;
  notice?: string;
  choiceCount: number;
  blankCount: number;
  shortCount: number;
  enableExtension: boolean;
  lessonNote?: string;
  knowledgePoints: KnowledgePoint[];
  config: AIConfig;
}): Promise<TaskPackage> {
  const {
    classGroup,
    materials,
    courseName,
    category,
    taskOrigin = 'material_self',
    lessonTitle,
    title,
    deadline,
    durationLabel,
    notice,
    choiceCount,
    blankCount,
    shortCount,
    enableExtension,
    lessonNote,
    knowledgePoints,
    config,
  } = params;

  const primaryMat = materials[0];
  const matNames = materials.map((m) => m.name);
  const cNum = Math.max(0, Math.min(20, Math.floor(choiceCount)));
  const bNum = Math.max(0, Math.min(20, Math.floor(blankCount)));
  const sNum = Math.max(0, Math.min(20, Math.floor(shortCount)));
  const total = cNum + bNum + sNum;

  const kp = knowledgePoints.find((k) => k.id === primaryMat?.kpId) || knowledgePoints[0];
  const pkgTitle =
    title?.trim() ||
    (materials.length > 1
      ? `${materials.length}份资料综合${category}`
      : `${(primaryMat?.name || kp.shortLabel).slice(0, 10)}${category}`);
  const resolvedDuration =
    durationLabel?.trim() || (category === '考试' ? '90 分钟' : category === '测试' ? '25 分钟' : '不限时');
  const resolvedNotice =
    notice?.trim() ||
    (category === '考试'
      ? '请独立作答并在截止前交卷，简答题请上传清晰完整的手写或文字推导过程。'
      : '作答时可先跳过难题，交卷前通过答题卡查看未作答题号；简答题支持拍照上传。');

  const matSummary = materials
    .map((m) => `《${m.name}》（${m.chapter}）：${m.summary}`)
    .join('\n');

  const sys = `你是高校《${courseName || '电路原理'}》课程出题助教。综合以下 ${materials.length} 份资料为「${classGroup.name}」生成一份${category}，包含：选择题 ${cNum} 题、填空题 ${bNum} 题、简答题 ${sNum} 题。${enableExtension ? '每道题必须附带 3 个循序渐进的拓展思考问答（extensions数组，长度3）。' : ''}严格输出JSON数组：[{"kind":"choice|blank|short","prompt":"题干","options":["选项1","选项2","选项3","选项4"],"correctIndex":0,"referenceAnswer":"参考答案","extensions":["拓展1","拓展2","拓展3"]}]`;
  const userMsg = `合并资料：\n${matSummary}\n补充重点：${lessonNote?.trim() || '结合多份资料核心重难点综合命题'}`;

  const mode = params.authoring;
  const ids = materials.map(m => m.id);
  if (mode === 'manual') {
    return {
      id: 'draft-' + Date.now(), title: pkgTitle, category, taskOrigin, lessonTitle, courseName,
      classId: classGroup.id, className: classGroup.name, deadline, durationLabel: resolvedDuration,
      notice: resolvedNotice, sourceMaterialName: matNames.join('、'), sourceMaterialNames: matNames,
      sourceMaterialIds: ids, questionSource: mode, createdAt: formatYMDHM(), enableExtension,
      questions: kinds.flatMap((kind, i) => Array.from({length:[cNum,bNum,sNum][i]}, (_,j) => ({
        id: 'manual-' + kind + j, kind, prompt: '', options: i===0?['','','','']:undefined,
        extensions: enableExtension?['','','']:undefined,
      }))),
      classSubmissions: [],
    };
  }
  if (mode === 'examples' && !circuitExamples(courseName || '', materials)) throw Error('当前资料不适用电路示例，请手动命题或使用已配置的模型。');
  const live = total > 0 && mode !== 'examples' ? await callCustomLLM(config, sys, userMsg, [], params.signal) : null;
  if (mode === 'model' && !live) throw Error('模型未返回结果，请检查连接或重试。');
  if (live) {
    try {
      const m = live.match(/\[[\s\S]*\]/);
      if (m) {
        const arr = JSON.parse(m[0]);
        if (mode === 'model') checkModelPaper(arr, [cNum,bNum,sNum], enableExtension);
        if (Array.isArray(arr) && arr.length > 0) {
          const parsedQuestions: TaskQuestion[] = arr.slice(0, total).map((item, idx) => ({
            id: `tq-ai-${Date.now()}-${idx}`,
            kind: item.kind === 'blank' || item.kind === 'short' ? item.kind : 'choice',
            prompt: String(item.prompt || `${kp.title}随堂练习 ${idx + 1}`),
            options: item.kind === 'choice' && Array.isArray(item.options) ? item.options.slice(0, 4) : undefined,
            correctIndex: item.kind === 'choice' ? Math.max(0, Math.min(3, Number(item.correctIndex) || 0)) : undefined,
            referenceAnswer: item.kind === 'choice' && mode === 'model' ? item.options[item.correctIndex] : item.referenceAnswer ? String(item.referenceAnswer) : undefined,
            explanation: typeof item.explanation === 'string' ? item.explanation : undefined,
            extensions: enableExtension
              ? (Array.isArray(item.extensions) && item.extensions.length >= 3
                  ? item.extensions.slice(0, 3).map(String)
                  : [
                      `如果改变本题中的一个元件参数或激励条件，结论会发生怎样的变化？`,
                      `本题核心原理在实际电路或实验室测量中容易受到哪些非理想因素干扰？`,
                      `尝试举出一个看似相似、但不能直接套用本题结论的反例电路。`,
                    ])
              : undefined,
          }));

          return {
            id: `tp-ai-${Date.now()}`,
            sourceMaterialIds: ids, questionSource:'model',
            title: pkgTitle,
            category,
            taskOrigin,
            lessonTitle,
            courseName: courseName || '电路原理',
            classId: classGroup.id,
            className: classGroup.name,
            deadline: deadline.trim() || formatDefaultDeadline(3),
            durationLabel: resolvedDuration,
            notice: resolvedNotice,
            sourceMaterialName: matNames.join('、'),
            sourceMaterialNames: matNames,
            createdAt: formatYMDHM(),
            enableExtension,
            questions: parsedQuestions,
            classSubmissions: [],
          };
        }
      }
    } catch (err) {
      if (mode === 'model' && err instanceof Error && !(err instanceof SyntaxError)) throw err;
    }
  }
  if (mode === 'model') throw Error('题目格式无法识别，请重试。');

  await delay(650);

  const choicePool: { prompt: string; options: string[]; correctIndex: number; extensions: string[] }[] = [
    {
      prompt: '一阶阻容串联电路原处于稳态，换路瞬间回路无冲激电流，一定连续不变的物理量是？',
      options: ['电容两端电压', '流过电容的电流', '电阻两端电压', '电源瞬时输出功率'],
      correctIndex: 0,
      extensions: [
        '如果两个初始电压不同的理想电容在换路瞬间直接并联，电容电压还会连续不变吗？',
        '换路瞬间电容电流跃变时，能量与电荷分别满足怎样的守恒关系？',
        '工程上常在芯片供电引脚旁放置去耦电容，这和电容电压不跃变有何关联？',
      ],
    },
    {
      prompt: '求含受控源线性单口网络的戴维南等效电阻时，正确的做法是？',
      options: [
        '独立源与受控源全部置零后做串并联化简',
        '独立源置零并保留受控源，在端口外加测试电源求电压电流比',
        '直接把受控源当开路处理',
        '只需用开路电压除以各支路电阻之和',
      ],
      correctIndex: 1,
      extensions: [
        '含受控源的无独立源单口网络，等效电阻可能出现负值吗？这意味着什么物理现象？',
        '什么时候选外加电压源法比外加电流源法列式更简洁？',
        '若网络端口开路电压与短路电流均为零，还能用二者比值求等效电阻吗？',
      ],
    },
    {
      prompt: '利用三要素法求换路后一阶电路的时间常数时，计算端口等效电阻应基于？',
      options: [
        '换路前电路且保留独立源',
        '换路后电路，将全部独立源置零后从储能元件端口看入',
        '换路后电路且将受控源一并置零',
        '直接取电路中所有电阻串联之和',
      ],
      correctIndex: 1,
      extensions: [
        '如果在换路后电路中再并联一个负载电阻，时间常数会变大还是变小？波形响应会变快还是变慢？',
        '电感一阶电路的时间常数与等效电阻是正比还是反比？从物理直觉解释原因。',
        '多开关先后二次换路时，第二阶段的时间常数能否沿用第一阶段的计算结果？',
      ],
    },
    {
      prompt: '正弦稳态串联支路含电阻 6Ω、感抗 11Ω、容抗 3Ω，该支路总复阻抗的模为？',
      options: ['20Ω', '14Ω', '10Ω', '8Ω'],
      correctIndex: 2,
      extensions: [
        '如果电源频率提高一倍，该串联支路总阻抗的模一定会增大吗？请举例说明。',
        '要让这条支路进入串联谐振，应该增大还是减小电源频率？',
        '画一画电阻、电感与电容三段电压的相量关系，看看总电压为何小于各端电压的代数和。',
      ],
    },
    {
      prompt: '用节点电压法分析仅含一个无伴理想电压源的电路时，最简洁的技巧是？',
      options: [
        '选取该理想电压源的一端作为参考节点',
        '直接把该电压源替换成短路导线',
        '将所有互电导均取正号简化计算',
        '忽略该支路的电流约束方程',
      ],
      correctIndex: 0,
      extensions: [
        '当电路里同时存在两个不共节点的无伴理想电压源时，应如何引入广义节点简化求解？',
        '如果电压源受另一支路电流控制，选参考节点后还需要补充哪条方程？',
        '比较节点电压法与网孔电流法，什么样的电路拓扑更适合节点法？',
      ],
    },
    {
      prompt: '串联谐振电路品质因数为 8、电源电压有效值 10V，谐振时电感与电容两端电压有效值均为？',
      options: ['10V，且二者同相叠加', '80V，且二者反相抵消', '1.25V，且相互垂直', '40V，总阻抗最大'],
      correctIndex: 1,
      extensions: [
        '高压电网中为何需要防止串联谐振过压，而收音机调谐电路却主动利用它？',
        '品质因数增大时，谐振曲线的通频带会变宽还是变窄？',
        '考虑实际电感线圈的铜损电阻后，谐振点与最高电容电压点是否严格重合？',
      ],
    },
  ];

  const blankPool: { prompt: string; referenceAnswer: string; extensions: string[] }[] = [
    {
      prompt: '零状态阻容阶跃响应中，经过一个时间常数后，电容电压达到稳态值的约 ____%。',
      referenceAnswer: '63.2',
      extensions: [
        '经过 3 个与 5 个时间常数后，响应分别距离稳态值还差百分之多少？',
        '若是零输入放电过程，经过一个时间常数后电容电压衰减到初始值的百分之多少？',
        '实验室中用方波测试时间常数时，为何方波半周期至少要大于 5 倍时间常数？',
      ],
    },
    {
      prompt: '已知单口网络开路电压为 12V、戴维南等效电阻为 4Ω，外接纯电阻负载获得最大功率时，负载阻值应取 ____Ω。',
      referenceAnswer: '4',
      extensions: [
        '最大功率传输条件下，电源侧的传输效率只有多少？为什么电力系统不按最大功率匹配来运行？',
        '在正弦交流电路中，负载复阻抗需要满足什么条件才能获得最大平均功率？',
        '如果负载电阻的取值范围受限于 6Ω 到 20Ω，最大功率会在哪个端点取得？',
      ],
    },
    {
      prompt: '关联参考方向下，若测得二端元件电压为 -5V、电流为 2A，则该元件实际 ____ 10W 功率（填“吸收”或“发出”）。',
      referenceAnswer: '发出',
      extensions: [
        '如果只把电流参考方向反转，电压方向不变，功率计算公式需要怎么改写？',
        '实际电路中的电阻元件有可能对外“发出”功率吗？电源元件有可能“吸收”功率吗？',
        '列写整张电路的功率平衡校验式时，如何避免漏算受控源的功率？',
      ],
    },
    {
      prompt: '对称三相星形连接电路中，线电压有效值是相电压有效值的 ____ 倍。',
      referenceAnswer: '√3',
      extensions: [
        '星形连接中，线电压在相位上超前还是滞后对应的相电压？角度是多少？',
        '若切换为三角形连接，线电流与相电流的幅值与相位关系如何变化？',
        '三相四线制负载不对称时，中线起到什么不可替代的作用？',
      ],
    },
  ];

  const shortPool: { prompt: string; referenceAnswer: string; extensions: string[] }[] = [
    {
      prompt: `结合《${matNames.join('》与《')}》，简述「${kp.title}」的核心分析步骤，并说明解题时最容易忽视的前提条件。`,
      referenceAnswer: `${kp.keyTakeaway} 易错点：${kp.commonPitfall}`,
      extensions: [
        `如果不满足「${kp.title}」的标准假设前提，原有解法会错在哪一步？`,
        `你能用生活中的类比，向刚接触电路的同学在 30 秒内讲明白这个原理吗？`,
        `如果把这道题搬到实验台实测，你会优先测量哪两个量来验证推导是否正确？`,
      ],
    },
    {
      prompt: '在阻容一阶阶跃响应实验中，实测时间常数常略大于标称计算值，请从元件与仪器两方面分析可能原因。',
      referenceAnswer: '薄膜电容标称容差、信号源内阻与回路接线电阻叠加，以及探头分布电容共同导致实测时间常数偏大。',
      extensions: [
        '如果想尽量减小信号源内阻对时间常数测量的影响，串联电阻的阻值选大一点好还是小一点好？',
        '用 1× 探头和 10× 探头测量同一高频节点波形时，哪一种对被测电路的负载效应更小？',
        '如果实验中发现波形出现明显过冲与振铃，说明回路中意外引入了哪种寄生参数？',
      ],
    },
    {
      prompt: '请解释正弦稳态电路中，为什么不能直接把电阻、感抗与容抗做代数相加来求总阻抗。',
      referenceAnswer: '电阻、电感与电容上的电压相位互不相同，感抗与容抗相位相反且均与电阻正交，必须按复阻抗矢量合成。',
      extensions: [
        '在什么特殊频率下，串联感抗与容抗会正好抵消，使总阻抗退化为纯电阻？',
        '如果是并联支路，直接把导纳相加和直接把阻抗相加，哪一种才是正确的？',
        '相量法之所以能把微积分方程化为代数方程，背后的数学前提是什么？',
      ],
    },
  ];

  const notePrefix = !mode && lessonNote?.trim() ? `（结合重点：${lessonNote.trim().slice(0, 18)}）` : '';
  const questions: TaskQuestion[] = [];

  for (let i = 0; i < cNum; i++) {
    const item = choicePool[i % choicePool.length];
    questions.push({
      id: `tq-${Date.now()}-c-${i}`,
      kind: 'choice',
      prompt: i === 0 && notePrefix ? `${item.prompt}${notePrefix}` : item.prompt,
      options: item.options,
      correctIndex: item.correctIndex,
      extensions: enableExtension ? item.extensions : undefined,
    });
  }

  for (let i = 0; i < bNum; i++) {
    const item = blankPool[i % blankPool.length];
    questions.push({
      id: `tq-${Date.now()}-b-${i}`,
      kind: 'blank',
      prompt: item.prompt,
      referenceAnswer: item.referenceAnswer,
      extensions: enableExtension ? item.extensions : undefined,
    });
  }

  for (let i = 0; i < sNum; i++) {
    const item = shortPool[i % shortPool.length];
    questions.push({
      id: `tq-${Date.now()}-s-${i}`,
      kind: 'short',
      prompt: item.prompt,
      referenceAnswer: item.referenceAnswer,
      extensions: enableExtension ? item.extensions : undefined,
    });
  }

  return {
    id: `tp-${Date.now()}`,
    sourceMaterialIds: ids, questionSource:'examples',
    title: pkgTitle,
    category,
    taskOrigin,
    lessonTitle,
    courseName: courseName || '电路原理',
    classId: classGroup.id,
    className: classGroup.name,
    deadline: deadline.trim() || formatDefaultDeadline(3),
    durationLabel: resolvedDuration,
    notice: resolvedNotice,
    sourceMaterialName: matNames.join('、'),
    sourceMaterialNames: matNames,
    createdAt: formatYMDHM(),
    enableExtension,
    questions,
    classSubmissions: [],
  };
}
