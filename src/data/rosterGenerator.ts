import {
  ClassGroup,
  LessonRecapRecord,
  StudentGradeBreakdown,
  StudentProfile,
  TaskClassSubmission,
  TaskPackage,
} from '../types';

const EE_EXTRA_NAMES = [
  '周予安', '唐知夏', '徐景行', '何清欢', '程牧野', '梁思齐', '宋知微', '韩叙白', '冯亦辰', '曹映雪',
  '邓嘉树', '彭若溪', '曾怀瑾', '萧云深', '田书禾', '董明澈', '袁清越', '潘彦博', '于晚舟', '蒋知远',
  '蔡慕言', '余星河', '杜清浅', '叶知秋', '苏景明', '魏舒窈', '吕承泽', '丁若楠', '任怀川', '姜清和',
]; // + 5 core = 35 students in 电气 2401 班

const AUTO_EXTRA_NAMES = [
  '孟知礼', '秦嘉佑', '顾清扬', '侯明远', '邵映真', '尹怀苏', '姚知新', '卢星野', '傅清宁', '钟亦航',
  '谭书颖', '廖承恩', '邹若愚', '熊明朗', '石清越', '戴嘉言', '夏怀安', '韦云舒', '方知行', '邱映竹',
  '江明哲', '白清漪', '康景铄', '毛若兰', '贺承欢', '段书行', '雷知微', '黎明轩', '史清音', '陶嘉禾',
]; // + 4 core = 34 students in 自动化 2402 班

const MC_EXTRA_NAMES = [
  '乔知白', '崔明泽', '龚清晏', '严若水', '覃怀远', '武书宁', '赖景辰', '樊映荷', '兰承志', '凌知意',
  '霍清风', '虞嘉木', '柯明宇', '裴若云', '庄怀璧', '殷书墨', '宁景初', '涂映月', '曲承乾', '牟知乐',
  '甘清泉', '景若谷', '詹明德', '甄怀瑾', '童书恒', '柏景和', '司映雪', '池承风', '乔映川',
]; // + 3 core = 32 students in 测控 2401 班

const KP_IDS = ['kp-kcl', 'kp-thevenin', 'kp-node', 'kp-transient', 'kp-phasor', 'kp-resonance'];

export function computeStudentGradeBreakdown(
  st: StudentProfile,
  bonusOverride?: number
): StudentGradeBreakdown {
  const existing = st.gradeBreakdown;
  const seed = parseInt(st.studentNo.slice(-3), 10) || 17;
  const base = st.predictedGrade;

  const classroomBonus =
    bonusOverride ??
    existing?.classroomBonus ??
    (base >= 90 ? 3 : base >= 84 ? 2 : base >= 78 ? 1 : 0);

  // The prediction can change with a bonus. Keep the stored attendance stable.
  const savedAttendance = existing?.attendanceLabel.match(/^(\d+)\s*\/\s*(\d+)$/);
  const attended = savedAttendance ? Number(savedAttendance[1]) : base >= 82 ? 12 : base >= 72 ? 11 : 10;
  const totalLessons = savedAttendance ? Number(savedAttendance[2]) : 12;
  const attendanceLabel = existing?.attendanceLabel || `${attended}/12`;
  const classroomScore =
    existing?.classroomScore ??
    Math.min(100, Math.max(60, Math.round(attended * 7.4 + (seed % 7) + (st.qaCount > 3 ? 4 : 1))));

  const homeworkScore =
    existing?.homeworkScore ??
    Math.min(100, Math.max(54, Math.round(base + ((seed % 5) - 2) * 1.5)));

  const testScore =
    existing?.testScore ??
    Math.min(100, Math.max(52, Math.round(base - 1 + ((seed % 7) - 3))));

  const examScore =
    existing?.examScore ??
    Math.min(100, Math.max(50, Math.round(base + ((seed % 6) - 3) * 1.4)));

  const classroomStatus =
    classroomBonus >= 3
      ? '高频抢答'
      : attended === totalLessons && classroomBonus >= 1
      ? '全勤活跃'
      : attended === totalLessons
      ? '全勤稳健'
      : attended === totalLessons - 1
      ? '请假 1 次'
      : '缺勤需跟进';

  // 平时总评 = 课堂 20% + 作业 35% + 测试 20% + 考试 25% + 互动加分 × 0.8
  const weighted =
    classroomScore * 0.2 + homeworkScore * 0.35 + testScore * 0.2 + examScore * 0.25 + classroomBonus * 0.8;
  const finalRegularScore = Math.min(100, Math.max(50, Math.round(weighted)));

  return {
    classroomScore,
    classroomBonus,
    attendanceLabel,
    classroomStatus,
    homeworkScore,
    testScore,
    examScore,
    finalRegularScore,
  };
}

function createGeneratedStudent(
  classId: string,
  major: string,
  name: string,
  indexInClass: number,
  stuPrefix: number
): StudentProfile {
  const no = String(stuPrefix + indexInClass + 20);
  const hash = (indexInClass * 17 + stuPrefix) % 29;
  const predictedGrade = Math.min(96, Math.max(63, 71 + hash));
  const taskCompletionRate = Math.min(100, Math.max(62, predictedGrade + ((indexInClass % 5) - 1) * 2));
  const wrongCount = predictedGrade >= 88 ? 0 : predictedGrade >= 78 ? 1 : 2;
  const wrongKpIds =
    wrongCount === 0
      ? []
      : wrongCount === 1
      ? [KP_IDS[(indexInClass + 1) % KP_IDS.length]]
      : [KP_IDS[indexInClass % KP_IDS.length], KP_IDS[(indexInClass + 3) % KP_IDS.length]];

  const mastery: Record<string, number> = {};
  KP_IDS.forEach((kp, kIdx) => {
    const isWrong = wrongKpIds.includes(kp);
    mastery[kp] = isWrong
      ? Math.max(54, predictedGrade - 14 + ((kIdx * 3) % 7))
      : Math.min(97, predictedGrade + 3 + ((kIdx * 5) % 8));
  });

  const bonus = indexInClass % 6 === 0 ? 3 : indexInClass % 4 === 0 ? 2 : indexInClass % 3 === 0 ? 1 : 0;

  const baseProfile: StudentProfile = {
    id: `stu-gen-${classId}-${indexInClass + 1}`,
    classId,
    name,
    studentNo: no,
    major,
    streakDays: 2 + (indexInClass % 10),
    points: 120 + predictedGrade * 2,
    predictedGrade,
    taskCompletionRate,
    qaCount: (indexInClass % 6) + 1,
    riskLevel: predictedGrade < 68 ? 'high_risk' : predictedGrade < 75 ? 'watch' : 'safe',
    wrongKpIds,
    submittedCount: predictedGrade >= 74 ? 2 : 1,
    mastery,
    tags: predictedGrade >= 88 ? ['全勤稳健'] : wrongCount >= 2 ? ['暂态待巩固'] : ['按时完课'],
    privateNotes: [],
    recentActivity:
      bonus > 0
        ? `课堂互动获评 +${bonus} 分，已完成本讲课后巩固`
        : '已完成本章节随堂快答与课后作业',
    aiDiagnosis:
      wrongCount === 0
        ? '各章节掌握均衡，课堂出勤与作业表现稳定。'
        : '近期在含受控源等效或换路初值判定偶有失误，建议结合课后题巩固。',
    nudgeCount: predictedGrade < 70 ? 1 : 0,
    evidenceLogs: [
      ...(bonus > 0
        ? [
            {
              id: `ev-cls-${classId}-${indexInClass}`,
              date: '第 6 讲',
              sourceType: '课堂' as const,
              title: `课堂抢答互动 +${bonus} 分`,
              excerpt: '准确回答换路瞬间电容电压连续性边界条件',
              bonusDelta: bonus,
            },
          ]
        : []),
      {
        id: `ev-hw-${classId}-${indexInClass}`,
        date: '2026-12-19',
        sourceType: '作业' as const,
        title: `一阶暂态课后巩固 ${Math.min(98, predictedGrade + 2)} 分`,
        excerpt: '按期提交，客观题与三要素列式完整',
      },
    ],
  };

  baseProfile.gradeBreakdown = computeStudentGradeBreakdown(baseProfile, bonus);
  baseProfile.predictedGrade = baseProfile.gradeBreakdown.finalRegularScore;
  return baseProfile;
}

/** 将原本 12 名种子学生扩展为 35 + 34 + 32 = 101 名真实班级规模，并补齐多维平时分档案 */
export function ensureRealisticClassRoster(
  classes: ClassGroup[],
  students: StudentProfile[]
): { classes: ClassGroup[]; students: StudentProfile[] } {
  const enrichedExisting = students.map((s) => {
    const gb = computeStudentGradeBreakdown(s);
    const hasClassLog = s.evidenceLogs.some((e) => e.sourceType === '课堂');
    const logs =
      !hasClassLog && gb.classroomBonus > 0
        ? [
            {
              id: `ev-cls-seed-${s.id}`,
              date: '第 5 讲',
              sourceType: '课堂' as const,
              title: `课堂互动表现 +${gb.classroomBonus} 分`,
              excerpt: '随堂快答与含受控源等效推导发言准确',
              bonusDelta: gb.classroomBonus,
            },
            ...s.evidenceLogs,
          ]
        : s.evidenceLogs;
    return {
      ...s,
      evidenceLogs: logs,
      gradeBreakdown: gb,
    };
  });

  const existingIds = new Set(enrichedExisting.map((s) => s.id));
  const additions: StudentProfile[] = [];

  const plan: { classId: string; major: string; names: string[]; prefix: number }[] = [
    { classId: 'cls-ee2401', major: '电气工程', names: EE_EXTRA_NAMES, prefix: 20240100 },
    { classId: 'cls-auto2402', major: '自动化', names: AUTO_EXTRA_NAMES, prefix: 20240200 },
    { classId: 'cls-mc2401', major: '测控技术', names: MC_EXTRA_NAMES, prefix: 20240300 },
  ];

  for (const cfg of plan) {
    const currentInClass = enrichedExisting.filter((s) => s.classId === cfg.classId);
    if (currentInClass.length < 30) {
      cfg.names.forEach((nm, idx) => {
        const gen = createGeneratedStudent(cfg.classId, cfg.major, nm, idx, cfg.prefix);
        if (!existingIds.has(gen.id)) {
          additions.push(gen);
        }
      });
    }
  }

  const allStudents = [...enrichedExisting, ...additions];
  const updatedClasses = classes.map((c) => {
    const count = allStudents.filter((s) => s.classId === c.id).length;
    return { ...c, studentCount: count };
  });

  return { classes: updatedClasses, students: allStudents };
}

/** 为任务包补齐：所属班级名、题目来源分类（课后巩固 vs 资料专题）、已批改/待批改示范包、以及约 28~31 份真实班级提交及逐题答案 */
export function enrichTaskPackagesForLargeClasses(
  packages: TaskPackage[],
  classes: ClassGroup[],
  students: StudentProfile[]
): TaskPackage[] {
  const extraSeedPackages: TaskPackage[] = [];

  if (!packages.some((p) => p.id === 'tp-graded-kcl')) {
    extraSeedPackages.push({
      id: 'tp-graded-kcl',
      title: '含受控源戴维南等效课后巩固',
      category: '作业',
      taskOrigin: 'lesson_post',
      lessonTitle: '第 4 讲 · 含受控源线性单口网络等效',
      courseName: '电路原理',
      classId: 'cls-ee2401',
      className: '电气 2401 班',
      deadline: '2026-12-14 23:59',
      durationLabel: '不限时',
      notice: '已由周明远老师批改完成，点击下方题号圆圈或「查看错题与批改解析」核对对错。',
      sourceMaterialName: '含受控源戴维南等效典型例题精讲',
      sourceMaterialNames: ['含受控源戴维南等效典型例题精讲'],
      createdAt: '2026-12-10',
      enableExtension: true,
      submitted: true,
      submittedAt: '2026-12-12 19:20',
      studentAnswers: {
        'tqg-1': 0, // 答对 (correctIndex: 0)
        'tqg-2': 0, // 答错 (correctIndex: 1，误把受控源置零)
        'tqg-3': '6', // 答对 (referenceAnswer: '6')
        'tqg-4': '先求端口开路电压 Uoc=12V，再独立源置零外加 1A 测试电流源求得 Req=6Ω。',
      },
      classSubmissions: [
        {
          id: 'tcs-stu01-graded',
          studentId: 'stu-01',
          studentName: '林清晏',
          studentNo: '20240103',
          submittedAt: '2026-12-12 19:20',
          answers: {
            'tqg-1': 0,
            'tqg-2': 0,
            'tqg-3': '6',
            'tqg-4': '先求端口开路电压 Uoc=12V，再独立源置零外加 1A 测试电流源求得 Req=6Ω。',
          },
          shortAnswerText: '先求端口开路电压 Uoc=12V，再独立源置零外加 1A 测试电流源求得 Req=6Ω。',
          aiScore: 85,
          teacherScore: 86,
          aiNote: '第 1、3、4 题准确，第 2 题误选将受控源一并置零。',
          teacherComment: '第 2 题注意：受控源表征内部耦合关系不可置零，必须保留并外加测试激励。简答题步骤清晰！',
          aiConfidence: 'high',
          reviewStatus: 'teacher_confirmed',
        },
      ],
      questions: [
        {
          id: 'tqg-1',
          kind: 'choice',
          prompt: '应用叠加定理分析含受控源线性电路时，受控源应当如何处理？',
          options: [
            '每个独立源单独作用的分电路中均保留受控源',
            '像独立源一样轮流单独作用，其余置零',
            '直接视为开路支路忽略不计',
            '仅在求电流分量时置零',
          ],
          correctIndex: 0,
          explanation: '受控源不是独立激励，而是电路内部支路耦合参数，任何分电路中都必须完整保留。',
          extensions: [
            '为什么线性电路中的功率不能直接用叠加定理把各分电路功率相加？',
            '如果受控源的控制量恰好在被置零独立源所在支路上，控制量会变成零吗？',
            '齐次性定理在实际多级放大电路增益推算中怎么快速应用？',
          ],
        },
        {
          id: 'tqg-2',
          kind: 'choice',
          prompt: '求含压控电流源单口网络的戴维南等效电阻 Req 时，标准做法是？',
          options: [
            '把独立源和压控电流源全部置零后做电阻串并联',
            '仅将独立源置零、保留受控源，在端口外加测试电源求 U/I',
            '把压控电流源直接当作短路导线',
            '用开路电压除以回路内所有电阻代数和',
          ],
          correctIndex: 1,
          explanation: '独立源置零（电压源短路、电流源开路）但受控源必须保留，外加测试电源求端口伏安比可得 Req。',
          extensions: [
            '含受控源单口网络的等效电阻可能算出来是负值吗？负电阻在物理上意味着什么？',
            '如果已知端口开路电压 Uoc≠0 且短路电流 Isc=0，此单口网络存在诺顿等效电路吗？',
            '对比外加电压源与外加电流源两种测试接法的方程复杂度。',
          ],
        },
        {
          id: 'tqg-3',
          kind: 'blank',
          prompt: '某线性有源单口网络开路电压为 12V，端口短路电流为 2A，则其戴维南等效电阻为 ____ Ω。',
          referenceAnswer: '6',
          explanation: '由 Req = Uoc / Isc = 12V / 2A = 6Ω。',
        },
        {
          id: 'tqg-4',
          kind: 'short',
          prompt: '简述利用「开路电压 + 外加测试源法」求含受控源网络戴维南等效电路的完整两步流程。',
          referenceAnswer: '第一步保留全部独立源与受控源求端口开路电压 Uoc；第二步仅将独立源置零、保留受控源，端口外加测试电压源求端口电流比值得 Req。',
        },
      ],
    });
  }

  if (!packages.some((p) => p.id === 'tp-ungraded-node')) {
    extraSeedPackages.push({
      id: 'tp-ungraded-node',
      title: '无伴电压源超节点资料专项练习',
      category: '作业',
      taskOrigin: 'material_self',
      courseName: '电路原理',
      classId: 'cls-ee2401',
      className: '电气 2401 班',
      deadline: '2026-12-20 23:59',
      durationLabel: '不限时',
      notice: '已提交答卷，简答题与手写推导正在等待老师复核确认。',
      sourceMaterialName: '无伴电压源超节点快速消元技巧',
      sourceMaterialNames: ['无伴电压源超节点快速消元技巧'],
      createdAt: '2026-12-19 18:00',
      enableExtension: false,
      submitted: true,
      submittedAt: '2026-12-20 11:30',
      studentAnswers: {
        'tqu-1': 0,
        'tqu-2': '把无伴电压源两端节点合并为广义超节点列写流出电流代数和为零，再补一条两节点电位差约束方程。',
      },
      studentAttachments: {
        'tqu-2': ['./teacher-assets/hw-preview-lin.png'],
      },
      classSubmissions: [
        {
          id: 'tcs-stu01-ungraded',
          studentId: 'stu-01',
          studentName: '林清晏',
          studentNo: '20240103',
          submittedAt: '2026-12-20 11:30',
          answers: {
            'tqu-1': 0,
            'tqu-2': '把无伴电压源两端节点合并为广义超节点列写流出电流代数和为零，再补一条两节点电位差约束方程。',
          },
          shortAnswerText: '把无伴电压源两端节点合并为广义超节点列写流出电流代数和为零，再补一条两节点电位差约束方程。',
          attachmentImages: ['./teacher-assets/hw-preview-lin.png'],
          aiScore: 91,
          aiNote: '超节点方程思路正确，手写电路图参考节点标注建议老师过目确认。',
          aiConfidence: 'uncertain',
          uncertainReason: '含手写拍照推导图，AI 已预评 91 分，待老师过目确认最终得分。',
          reviewStatus: 'needs_teacher',
        },
      ],
      questions: [
        {
          id: 'tqu-1',
          kind: 'choice',
          prompt: '当电路中含有不接参考节点的无伴理想电压源时，列写节点电压方程的标准技巧是？',
          options: [
            '将无伴电压源两端节点圈作超节点列 KCL，并补充节点电位差约束方程',
            '直接把理想电压源等效变换为诺顿电流源',
            '令流过理想电压源的电流恒为零',
            '把该电压源内阻设为无穷大',
          ],
          correctIndex: 0,
          explanation: '理想无伴电压源无法做电源等效变换，应采用广义超节点 KCL 加电位约束方程求解。',
        },
        {
          id: 'tqu-2',
          kind: 'short',
          prompt: '请写出含无伴理想电压源电路采用「超节点法」消元的两个关键步骤。',
          referenceAnswer: '① 将无伴电压源及两端节点包围成广义节点列写 KCL；② 补充两端节点电压之差等于该电压源电压的辅助约束方程。',
        },
      ],
    });
  }

  if (!packages.some((p) => p.id === 'tp-auto2402-post')) {
    extraSeedPackages.push({
      id: 'tp-auto2402-post',
      notice: '提交前可随时切换题号修改；简答题支持文字或拍照上传。',
      title: '换路定则与电容电流跃变课后巩固',
      category: '作业',
      taskOrigin: 'lesson_post',
      lessonTitle: '第 6 讲 · 换路定则与双通道示波器实测',
      courseName: '电路原理',
      classId: 'cls-auto2402',
      className: '自动化 2402 班',
      deadline: '2026-12-22 23:59',
      durationLabel: '不限时',
      sourceMaterialName: '双通道示波器捕捉 RC 换路电流跃变',
      sourceMaterialNames: ['双通道示波器捕捉 RC 换路电流跃变'],
      createdAt: '2026-12-19 11:55',
      enableExtension: true,
      classSubmissions: [
        {
          id: 'tcs-auto-chen',
          studentId: 'stu-05',
          studentName: '陈明轩',
          studentNo: '20240131',
          submittedAt: '2026-12-20 09:25',
          shortAnswerText: '电容电压不突变，但采样电阻两端电压在 0+ 时刻出现跃变尖峰。',
          aiScore: 76,
          aiNote: '定性结论正确，缺少具体 0+ 初始电流数值计算式。',
          aiConfidence: 'uncertain',
          uncertainReason: '简答题仅给出定性描述未列数值计算式，请老师核定分值。',
          reviewStatus: 'needs_teacher',
        },
      ],
      questions: [
        {
          id: 'tqa-1',
          kind: 'choice',
          prompt: 'RC 串联电路接通直流阶跃电压源瞬间（t = 0+），若电容初值为零，此时电容相当于？',
          options: ['短路导线', '开路断线', '无穷大电阻', '恒流源'],
          correctIndex: 0,
        },
        {
          id: 'tqa-2',
          kind: 'short',
          prompt: '解释为何换路瞬间电容端电压连续不变，而流过电容的电流却可以发生突变。',
          referenceAnswer: '电容电压由电荷积分决定，有限电流下电荷不突变；而电容电流 i=C(du/dt) 取决于电压变化率，电压斜率突变时电流随之跃变。',
        },
      ],
    });
  }

  const combinedPackages = [...packages, ...extraSeedPackages];

  return combinedPackages.map((pkg, pkgIdx) => {
    // Newly issued tasks start empty. Reloading a tab must never manufacture submissions.
    if (pkg.id.startsWith('pkg-')) return pkg;
    const cls = classes.find((c) => c.id === pkg.classId) || classes[0];
    const classStudents = students.filter((s) => s.classId === (cls?.id || pkg.classId));
    const origin =
      pkg.taskOrigin ||
      (pkg.id === 'tp-hw-transient' || pkg.title.includes('课后') || pkg.title.includes('随堂')
        ? 'lesson_post'
        : 'material_self');

    const buildAnswersForScore = (score: number, shortOverride?: string) => {
      const ans: Record<string, string | number> = {};
      pkg.questions.forEach((q, qIdx) => {
        if (q.kind === 'choice') {
          const rightIdx = q.correctIndex ?? 0;
          const makeWrong = score < 88 && qIdx === pkg.questions.length - 2;
          ans[q.id] = makeWrong ? (rightIdx + 1) % Math.max(2, q.options?.length || 4) : rightIdx;
        } else if (q.kind === 'blank') {
          const ref = q.referenceAnswer || '63.2';
          ans[q.id] = score < 78 ? '36.8' : ref;
        } else if (q.kind === 'short') {
          ans[q.id] =
            shortOverride ||
            (q.referenceAnswer
              ? `依据课堂推导：${q.referenceAnswer}`
              : '先由换路前稳态求初值，再将独立源置零求等效电阻与时间常数。');
        }
      });
      return ans;
    };

    const existingSubs = (pkg.classSubmissions || []).map((sub) => ({
      ...sub,
      answers:
        sub.answers !== undefined
          ? sub.answers
          : buildAnswersForScore(sub.teacherScore ?? sub.aiScore, sub.shortAnswerText),
    }));

    const submittedIds = new Set(existingSubs.map((s) => s.studentId));
    // Keep stu-01 (林清晏) unsubmitted on seeded unsubmitted packages so student & nudge testing works naturally!
    const targetSubCount = pkgIdx === 0 ? 31 : pkgIdx === 1 ? 29 : 26;
    const extraSubs: TaskClassSubmission[] = [];

    for (let i = 0; i < classStudents.length && existingSubs.length + extraSubs.length < targetSubCount; i++) {
      const st = classStudents[i];
      if (st.id === 'stu-01' || submittedIds.has(st.id)) continue;
      // Leave 3-4 specific students unsubmitted for realistic nudge list
      if (st.id === 'stu-gen-cls-ee2401-4' || st.id === 'stu-gen-cls-ee2401-9' || st.id === 'stu-gen-cls-ee2401-15') {
        continue;
      }
      const sc = st.gradeBreakdown?.homeworkScore ?? st.predictedGrade;
      extraSubs.push({
        id: `tcs-auto-${pkg.id}-${st.id}`,
        studentId: st.id,
        studentName: st.name,
        studentNo: st.studentNo,
        submittedAt: i % 2 === 0 ? '2026-12-20 13:45' : '2026-12-19 21:20',
        answers: buildAnswersForScore(sc),
        shortAnswerText:
          pkg.questions.some((q) => q.kind === 'short')
            ? '先确定换路瞬间储能元件初值，再求稳态终值与换路后无源网络时间常数。'
            : undefined,
        aiScore: sc,
        aiNote: sc >= 88 ? '客观题与填空题全部准确，步骤严谨。' : '核心步骤正确，个别细节可进一步完善。',
        aiConfidence: 'high',
        reviewStatus: 'ai_passed',
      });
    }

    return {
      ...pkg,
      className: pkg.className || cls?.name || '电气 2401 班',
      taskOrigin: origin,
      lessonTitle:
        pkg.lessonTitle ||
        (origin === 'lesson_post' ? '第 6 讲 · 一阶暂态三要素法' : undefined),
      classSubmissions: [...existingSubs, ...extraSubs],
    };
  });
}

export const INITIAL_LESSON_RECAPS: LessonRecapRecord[] = [
  {
    id: 'recap-lesson-05',
    classId: 'cls-ee2401',
    className: '电气 2401 班',
    courseName: '电路原理',
    lessonTitle: '第 5 讲 · 一阶暂态换路定则与三要素推导',
    lessonType: '新授课',
    dateLabel: '2026-12-18 14:00',
    durationLabel: '45 分钟',
    room: '教三 402',
    presentCount: 34,
    totalCount: 35,
    paceGoodPct: 88,
    materialCount: 2,
    interactionRecords: [
      { studentId: 'stu-02', studentName: '沈知行', modeLabel: '抢答', tag: '推导严谨', bonusPoints: 3 },
      { studentId: 'stu-03', studentName: '周书瑶', modeLabel: '随机互动', tag: '思路清晰', bonusPoints: 2 },
      { studentId: 'stu-01', studentName: '林清晏', modeLabel: '抢答', tag: '积极互动', bonusPoints: 1 },
    ],
    pollSummary: {
      question: '换路瞬间电容电流为什么可以发生跃变，请用物理直观或方程说明？',
      answeredCount: 31,
      topOptionLabel: '已收 31 份自由作答',
      studentResponses: [
        {
          studentId: 'stu-02',
          studentName: '沈知行',
          answerLabel: '电容储存的电场能量与端电压平方成正比，能量有限决定了电压不能突变；而电流 i_C = C·du_C/dt，只要导数在 0+ 时刻存在有限阶跃，电流就由换路后的外电路电阻网络直接重新决定，因此可以跃变。',
        },
        {
          studentId: 'stu-03',
          studentName: '周书瑶',
          answerLabel: '换路瞬间电容相当于恒压源 u_C(0+)，此时外电路拓扑变了，按 KVL 算出来的支路电流自然会瞬间跳变。',
        },
        {
          studentId: 'stu-01',
          studentName: '林清晏',
          answerLabel: '电压不能突变是因为电流有限，但电流本身不受能量连续性直接约束，所以可以跃变。',
        },
        {
          studentId: 'stu-07',
          studentName: '许嘉宁',
          answerLabel: '用双通道示波器看采样电阻电压时，0+ 时刻直接出现尖峰电流，验证了电流跃变而电容电压平滑过渡。',
        },
        {
          studentId: 'stu-10',
          studentName: '谢明川',
          answerLabel: '因为开关闭合瞬间回路电阻变小了，所以电流会突变，但电感电流才不能突变。',
        },
      ],
    },
    doubtsSummary: [
      {
        id: 'rd-1',
        studentName: '谢明川',
        text: '求时间常数时，受控源的控制量支路需要一起保留吗？',
        upvotes: 6,
        resolved: true,
      },
      {
        id: 'rd-2',
        studentName: '林清晏',
        text: '换路后等效电路里电容应该画成恒压源还是开路？',
        upvotes: 4,
        resolved: true,
      },
    ],
    aiRecap: {
      generatedAt: '2026-12-18 14:46',
      highlights: '全班到课 34/35 人，课堂同频度达 88%；自由快答共回收 31 份，沈知行、周书瑶从能量连续性与等效恒压源双视角完成严谨表述。',
      painPoints: '仍有 5 名同学误将受控源在求时间常数时置零，4 名同学混淆 t=0+ 等效恒压源与 t→∞ 稳态开路。',
      nextAdvice: '下节课前用 4 分钟板书对比「0+ 恒压源 vs ∞ 开路」，并向谢明川等 5 位同学定向推送 2 道含受控源时间常数课后巩固题。',
    },
  },
  {
    id: 'recap-lesson-04',
    classId: 'cls-ee2401',
    className: '电气 2401 班',
    courseName: '电路原理',
    lessonTitle: '第 4 讲 · 含受控源戴维南等效与最大功率传输',
    lessonType: '习题课',
    dateLabel: '2026-12-15 08:00',
    durationLabel: '45 分钟',
    room: '教三 402',
    presentCount: 35,
    totalCount: 35,
    paceGoodPct: 82,
    materialCount: 2,
    interactionRecords: [
      { studentId: 'stu-07', studentName: '许嘉宁', modeLabel: '抢答', tag: '直觉敏锐', bonusPoints: 2 },
      { studentId: 'stu-10', studentName: '谢明川', modeLabel: '点名互动', tag: '需课后引导', bonusPoints: 1 },
    ],
    pollSummary: {
      question: '含受控源单口网络求等效电阻 R_eq 时，为什么要保留受控源并外加测试电源？',
      answeredCount: 33,
      topOptionLabel: '已收 33 份自由作答',
      studentResponses: [
        {
          studentId: 'stu-01',
          studentName: '林清晏',
          answerLabel: '受控源代表网络内部的耦合约束，不是外部激励；外加测试电源 u_0 求端口伏安比 u_0/i_0 才能准确体现内部受控增益对端口阻值的影响。',
        },
        {
          studentId: 'stu-02',
          studentName: '沈知行',
          answerLabel: '若把受控源也置零，等于破坏了电路本身的拓扑方程，算出的等效电阻会遗漏负阻或放大效应。',
        },
        {
          studentId: 'stu-07',
          studentName: '许嘉宁',
          answerLabel: '特别是无独立源网络，开路电压和短路电流都为 0，只能独立源置零后外加测试电源求比值。',
        },
      ],
    },
    doubtsSummary: [
      {
        id: 'rd-3',
        studentName: '许嘉宁',
        text: '开路电压和短路电流都为零的无独立源网络怎么求等效电阻？',
        upvotes: 8,
        resolved: true,
      },
    ],
    aiRecap: {
      generatedAt: '2026-12-15 08:48',
      highlights: '全员 35/35 满勤，外加电源法核心步骤达成共识，许嘉宁提出无独立源网络边界好问题引发 8 人同问。',
      painPoints: '部分同学列写外加测试电压源电流方向时容易与关联参考方向搞反，导致等效电阻算出负号。',
      nextAdvice: '批阅课后作业时重点留意端口参考方向标注，鼓励学有余力同学完成负阻物理意义拓展问答。',
    },
  },
  {
    id: 'recap-auto-exp-03',
    classId: 'cls-auto2402',
    className: '自动化 2402 班',
    courseName: '电路原理',
    lessonTitle: '实验三 · 双通道示波器捕捉 RC 换路阶跃响应',
    lessonType: '实验课',
    dateLabel: '2026-12-16 16:00',
    durationLabel: '90 分钟',
    room: '实验楼 B204',
    presentCount: 33,
    totalCount: 34,
    paceGoodPct: 91,
    materialCount: 1,
    interactionRecords: [
      { studentId: 'stu-04', studentName: '宋砚白', modeLabel: '抢答', tag: '推导严谨', bonusPoints: 2 },
    ],
    pollSummary: {
      question: '示波器探头共地限制下，如何同时准确测量电容电压和回路采样电流波形？',
      answeredCount: 28,
      topOptionLabel: '已收 28 份自由作答',
      studentResponses: [
        {
          studentId: 'stu-04',
          studentName: '宋砚白',
          answerLabel: '把采样小电阻放在接地端一侧，两根探头地线夹同时接在公共参考地，CH1 测串联总压或反相差分，避免探头地线直接短接元件。',
        },
      ],
    },
    doubtsSummary: [
      {
        id: 'rd-4',
        studentName: '宋砚白',
        text: '信号源内阻 50Ω 对实测时间常数 τ 的偏差大约影响多少？',
        upvotes: 5,
        resolved: true,
      },
    ],
    aiRecap: {
      generatedAt: '2026-12-16 17:35',
      highlights: '实验台共地接线零短路事故，91% 小组在 40 分钟内完成 63.2% 稳态点光标标定。',
      painPoints: '3 个实验小组初读 τ 时忘记计入函数发生器 50Ω 输出内阻导致实测偏大。',
      nextAdvice: '实验报告要求补充「计入 50Ω 源内阻后的理论修正值」对比栏。',
    },
  },
  {
    id: 'recap-mc-rev-02',
    classId: 'cls-mc2401',
    className: '测控 2401 班',
    courseName: '电路原理',
    lessonTitle: '阶段复习 · 节点电压、超节点与等效定理串联梳理',
    lessonType: '复习课',
    dateLabel: '2026-12-11 10:00',
    durationLabel: '45 分钟',
    room: '教二 305',
    presentCount: 31,
    totalCount: 32,
    paceGoodPct: 86,
    materialCount: 1,
    interactionRecords: [],
    doubtsSummary: [],
    aiRecap: {
      generatedAt: '2026-12-11 10:47',
      highlights: '完成前四章解题方法决策树梳理，无伴电压源超节点消元正确率提升至 89%。',
      painPoints: '混合含受控源与超节点题型时，辅助控制方程容易漏列。',
      nextAdvice: '下周阶段测验前发放一份超节点速查讲义供自主查漏补缺。',
    },
  },
];
