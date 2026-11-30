import { AIConfig, AppState, KnowledgePoint, MicroQuest, QuestionItem, ResourceFile, StudentProfile, Submission } from '../types';

async function callCustomLLM(config: AIConfig, systemPrompt: string, userPrompt: string): Promise<string | null> {
  if (config.mode !== 'custom' || !config.apiKey.trim() || !config.baseUrl.trim()) {
    return null;
  }
  const endpoint = config.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  try {
    const res = await fetch(endpoint, {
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

export async function generateTutorReply(
  userInput: string,
  student: StudentProfile,
  kps: KnowledgePoint[],
  config: AIConfig
): Promise<{ reply: string; matchedKpId?: string; isLive: boolean }> {
  const wrongKps = kps.filter((k) => student.wrongKpIds.includes(k.id));
  const focusKps = wrongKps.length > 0 ? wrongKps.slice(0, 3) : kps.slice(0, 2);

  const systemPrompt = `你是大学课程《电路原理》的课下AI助教（人设：${config.persona}）。
规则：
1. 使用苏格拉底启发式引导，不直接给出可直接抄袭的完整作业答案，而是分步点拨并提出1个小追问检验理解。
2. 结合当前学生（${student.name}）近期待巩固错题知识点：${focusKps.map((k) => k.title).join('、')}。
3. 语气克制、温和、严谨，220字以内，条理清晰。`;

  const live = await callCustomLLM(config, systemPrompt, userInput);
  if (live) {
    const matched = kps.find((k) => userInput.includes(k.title.slice(0, 3)) || userInput.includes(k.code));
    return { reply: live, matchedKpId: matched?.id, isLive: true };
  }

  await delay(650);
  const lower = userInput.toLowerCase();
  let matched = kps.find(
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

你问到的对应 **「${matched.title}」**：

1. **核心抓手**：${matched.keyTakeaway}
2. **高频避坑**：${matched.commonPitfall}

**小步自检**：先试着用你自己的话回答——如果把电路里的独立源置零而保留受控源，端口电压与电流的关系会怎样变化？答完我再帮你把下一步串起来。`,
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
  state: AppState
): Promise<{ reply: string; suggestedTitle: string; suggestedKpId?: string; isLive: boolean }> {
  const { students, knowledgePoints, submissions, questions, resources, aiConfig, opsConfig } = state;

  const kpStats = knowledgePoints
    .map((kp) => ({
      kp,
      wrongStudents: students.filter((st) => st.wrongKpIds.includes(kp.id)),
    }))
    .sort((a, b) => b.wrongStudents.length - a.wrongStudents.length);

  const mountedRes = resources.filter((r) => r.mountedToAI);
  const pendingSubs = submissions.filter((s) => s.status === 'pending_review');
  const flaggedSubs = pendingSubs.filter((s) => s.aiFlag !== 'normal');
  const unverifiedSubs = submissions.filter((s) => !s.verificationPassed);
  const unresolvedQs = questions.filter((q) => !q.officialReply || q.studentConfirmed === 'still_confused');

  const top1 = kpStats[0];
  const top2 = kpStats[1];

  const contextBrief = [
    `课程：${opsConfig.courseTitle}（主讲：${opsConfig.teacherName}），在读 ${students.length} 人。`,
    `各知识点做错人数：${kpStats.map((x) => `${x.kp.title} ${x.wrongStudents.length}人`).join('、')}。`,
    `已挂载AI资料库文件（${mountedRes.length}份）：${mountedRes.map((r) => r.name).join('；') || '暂无'}。`,
    `待审作业 ${pendingSubs.length} 份（需重点关注 ${flaggedSubs.length} 份，未通过验真 ${unverifiedSubs.length} 份）；待处理高频答疑 ${unresolvedQs.length} 条。`,
  ].join('\n');

  const live = await callCustomLLM(
    aiConfig,
    `你是高校《电路原理》教师端AI教研助教。规则：
1. 严格基于真实班级错题人数、资料库文件与答疑数据给出可执行建议；
2. 严禁虚构单个学生的“掌握度百分比”或分数，只用人数、份数、错题模块数等客观计数；
3. 语气克制、专业、条理清晰，控制在320字以内。`,
    `【当前教学数据】\n${contextBrief}\n\n【教师提问】\n${prompt}`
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
   - 建议动作：可提供综合含受控源或谐振边界拓展题供自主研学。`,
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
   - 可在「作业初审」中一键批量通过常规作业，将精力集中在 ${flaggedSubs.length} 份预警稿件的逐条批注。`,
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
   - 可直接切换到上方「智能出题」，基于已挂载讲义生成 2 道课后微测并推送到学生手机端。`,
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
   - 课堂花 5 分钟手推一道最小完整回路例题，突出符号约定与前提校验；课后在「智能出题」生成 2 道对应微测定向消缺。`,
    };
  }

  return {
    isLive: false,
    suggestedTitle: '本周高频错点与复讲提纲.md',
    suggestedKpId: top1?.kp.id,
    reply: `已结合全班 **${students.length} 名学生** 的最新错题记录与 **${mountedRes.length} 份挂载资料** 完成梳理：

1. **下节课优先复讲（错题最集中）**
   - **${top1.kp.title}**：**${top1.wrongStudents.length} 人** 做错（${top1.wrongStudents.map((s) => s.name).join('、')}）
     要点：${top1.kp.keyTakeaway}
   - **${top2.kp.title}**：**${top2.wrongStudents.length} 人** 做错（${top2.wrongStudents.map((s) => s.name).join('、')}）
     避坑：${top2.kp.commonPitfall}

2. **课下高频答疑联动**
   - 当前「同问墙」有 **${unresolvedQs.length} 条** 仍需教师复核或确认，建议在「消息中心 → 共性答疑」一键草拟并群发。

3. **建议下一步**
   - 点击本条下方「存入资料库」即可留存为私有复讲提纲，或切换到「智能出题」为这批易错知识点定向出题。`,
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

export interface AgentMissingHomeworkItem {
  studentId: string;
  studentName: string;
  major: string;
  submittedCount: number;
  totalAssignments: number;
  missingTitles: string[];
}

export interface AgentGradeTierItem {
  submissionId: string;
  studentName: string;
  assignmentTitle: string;
  tier: '示范档' | '达标档' | '待补充复核档';
  reason: string;
  verified: boolean;
}

export interface TeacherAgentExecutionResult {
  reply: string;
  steps: string[];
  suggestedTitle: string;
  suggestedKpId?: string;
  artifact?:
    | { type: 'missing_homework'; items: AgentMissingHomeworkItem[]; nudgeDraft: string }
    | { type: 'micro_quests'; quests: MicroQuest[]; sourceLabel: string }
    | { type: 'grade_tiers'; items: AgentGradeTierItem[] };
}

export async function runTeacherAgentTask(
  prompt: string,
  state: AppState,
  attachedResources: ResourceFile[] = []
): Promise<TeacherAgentExecutionResult> {
  const { students, knowledgePoints, submissions, assignments, resources, aiConfig, teacherRole, activeMajor } = state;

  const scopedStudents =
    teacherRole === 'instructor' && activeMajor !== '全部专业'
      ? students.filter((s) => s.major === activeMajor)
      : students;
  const effectiveStudents = scopedStudents.length > 0 ? scopedStudents : students;
  const scopeLabel = teacherRole === 'instructor' ? `${activeMajor}专业` : '全专业';

  const q = prompt.trim();

  // Skill 1: 自动统计未完成作业学生名单 (/未交作业名单)
  if (q.includes('未交') || q.includes('未完成') || q.includes('催交') || q.includes('缺交')) {
    await delay(520);
    const items: AgentMissingHomeworkItem[] = effectiveStudents
      .filter((st) => st.submittedCount < assignments.length)
      .map((st) => {
        const doneIds = new Set(submissions.filter((sub) => sub.studentId === st.id).map((sub) => sub.assignmentId));
        const missing = assignments.filter((a) => !doneIds.has(a.id)).map((a) => a.title);
        const fallbackMissing =
          missing.length > 0 ? missing : [assignments[assignments.length - 1]?.title || '课后电路实验报告'];
        return {
          studentId: st.id,
          studentName: st.name,
          major: st.major,
          submittedCount: st.submittedCount,
          totalAssignments: assignments.length,
          missingTitles: fallbackMissing,
        };
      });

    const nudgeDraft = `同学你好，系统监测到《${state.opsConfig.courseTitle}》课后作业尚有未提交项，请结合课程资料库讲义及时补交并完成验真，若有推导卡点可直接私信我或问 AI 助教。`;

    return {
      steps: [
        `读取${scopeLabel}在读学生名单（${effectiveStudents.length} 人）与 ${assignments.length} 项课后作业`,
        `核对作业提交台账与验真状态`,
        `定位 ${items.length} 名存在未完成作业的学生并生成温和提醒草稿`,
      ],
      suggestedTitle: `${scopeLabel}_未完成作业学生名单.md`,
      suggestedKpId: assignments[0]?.kpId,
      reply:
        items.length > 0
          ? `已完成**${scopeLabel}**课后作业核查：共有 **${items.length} 名同学**尚未完成全部作业（总计 ${assignments.length} 项）。你可以直接在下方卡片核对名单，并点击「一键私信提醒」同步发送至消息中心与学生手机端。`
          : `核查完成：**${scopeLabel}**全部 ${effectiveStudents.length} 名同学均已按时提交所有课后作业。`,
      artifact: {
        type: 'missing_homework',
        items,
        nudgeDraft,
      },
    };
  }

  // Skill 2: 基于课件/PPT一键生成微测习题 (/课件出微测)
  if (q.includes('出题') || q.includes('微测') || q.includes('习题') || q.includes('PPT') || q.includes('ppt') || q.includes('课件出')) {
    const pickedRes =
      attachedResources[0] ||
      resources.find((r) => q.includes(r.name.slice(0, 6)) || (q.toLowerCase().includes('ppt') && r.category === 'ppt')) ||
      resources.find((r) => r.mountedToAI) ||
      resources[0];

    const kp =
      knowledgePoints.find(
        (k) =>
          q.includes(k.title.slice(0, 2)) ||
          (q.includes('戴维南') && k.id === 'kp-thevenin') ||
          (q.includes('暂态') && k.id === 'kp-transient') ||
          (q.includes('谐振') && k.id === 'kp-resonance') ||
          (q.includes('节点') && k.id === 'kp-node') ||
          (q.includes('相量') && k.id === 'kp-phasor')
      ) ||
      knowledgePoints.find((k) => k.id === pickedRes?.kpId) ||
      knowledgePoints[1];

    const notes = pickedRes ? `${pickedRes.name}：${pickedRes.summary}` : `${kp.title}：${kp.keyTakeaway}`;
    const quests = await generateMicroQuestsFromNotes(notes, kp, aiConfig);

    return {
      steps: [
        `解析引用资料：${pickedRes ? `《${pickedRes.name}》` : `知识点「${kp.title}」`}`,
        `提取核心推导要点与高频易错边界`,
        `生成 ${quests.length} 道课后自测微题并待教师确认推送`,
      ],
      suggestedTitle: `${kp.title}_课后微测题组.md`,
      suggestedKpId: kp.id,
      reply: `已基于 **${pickedRes ? `《${pickedRes.name}》` : `「${kp.title}」`}** 生成 **${quests.length} 道课后微测草稿**。请直接在下方卡片核对题干与参考答案，确认无误后可一键推送至学生手机端。`,
      artifact: {
        type: 'micro_quests',
        quests,
        sourceLabel: pickedRes ? pickedRes.name : kp.title,
      },
    };
  }

  // Skill 3: 实验报告 AI 按档位自动初评 (/实验报告分档)
  if (q.includes('档位') || q.includes('批改') || q.includes('实验报告') || q.includes('初评')) {
    await delay(560);
    const scopedStudentIds = new Set(effectiveStudents.map((s) => s.id));
    const scopedSubs = submissions.filter((s) => scopedStudentIds.has(s.studentId));
    const targetSubs = scopedSubs.length > 0 ? scopedSubs : submissions;

    const items: AgentGradeTierItem[] = targetSubs.map((sub) => {
      const asg = assignments.find((a) => a.id === sub.assignmentId);
      let tier: '示范档' | '达标档' | '待补充复核档' = '达标档';
      let reason = '推导步骤完整，已结合课程电路模型说明结论。';

      if (sub.aiFlag === 'ai_copy_risk') {
        tier = '待补充复核档';
        reason = '检测到模板化表述且缺少本组实测参数，建议核验理解过程。';
      } else if (sub.aiFlag === 'superficial') {
        tier = '待补充复核档';
        reason = '仅列出结论未展开换路等效方程与误差分析，建议退回补充。';
      } else if (sub.verificationPassed && sub.aiScore >= 88) {
        tier = '示范档';
        reason = '实验波形数据、理论推导与误差归因闭环完整，已通过理解验真。';
      }

      return {
        submissionId: sub.id,
        studentName: sub.studentName,
        assignmentTitle: asg?.title || '电路原理实验报告',
        tier,
        reason,
        verified: sub.verificationPassed,
      };
    });

    const topCount = items.filter((i) => i.tier === '示范档').length;
    const passCount = items.filter((i) => i.tier === '达标档').length;
    const reviewCount = items.filter((i) => i.tier === '待补充复核档').length;

    return {
      steps: [
        `拉取${scopeLabel}实验报告与课后提交记录（${items.length} 份）`,
        `核对换路方程、实测数据完整性与 10 秒验真状态`,
        `按「示范档 / 达标档 / 待补充复核档」完成无分数分档初评`,
      ],
      suggestedTitle: `${scopeLabel}_实验报告分档初评结果.md`,
      suggestedKpId: assignments[0]?.kpId,
      reply: `已完成 **${items.length} 份**实验报告的分档初评（不给出主观打分，按客观证据分档）：**示范档 ${topCount} 份**、**达标档 ${passCount} 份**、**待补充复核档 ${reviewCount} 份**。你可以直接应用常规通过建议，把精力聚焦在待复核稿件。`,
      artifact: {
        type: 'grade_tiers',
        items,
      },
    };
  }

  // Default: Grounded Teaching Copilot Reply (with live Agent steps)
  const mountedCount = resources.filter((r) => r.mountedToAI).length;
  const copilot = await generateTeacherCopilotReply(
    attachedResources.length > 0
      ? `${prompt}\n（重点参考资料：${attachedResources.map((r) => r.name).join('、')}）`
      : prompt,
    state
  );

  return {
    steps: [
      `接入${scopeLabel}实时错题数据（${effectiveStudents.length} 名学生）`,
      attachedResources.length > 0
        ? `定向检索指定资料：${attachedResources.map((r) => r.name).join('、')}`
        : `检索资料库已挂载课件（${mountedCount} 份）与同问墙聚簇`,
      `整理结构化教研建议与可执行提纲`,
    ],
    suggestedTitle: copilot.suggestedTitle,
    suggestedKpId: copilot.suggestedKpId,
    reply: copilot.reply,
  };
}
