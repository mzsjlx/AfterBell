import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Eye,
  Heart,
  MessageSquare,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Star,
  X,
} from 'lucide-react';
import { AppState, PlazaDiscussionTopic } from '../../types';
import { AskAfterBellNavIcon, TEACHER_ASSET_BASE } from './TeacherEditorialAssets';

export type PlazaTabKey = 'feed' | 'resources' | 'essays' | 'topics';

interface PlazaViewProps {
  state: AppState;
  initialQuery?: string;
  initialTab?: PlazaTabKey;
  onCreatePost: (payload: { topic: PlazaDiscussionTopic; chapter: string; title: string; content: string }) => void;
  onBookmarkMaterial: (id: string) => void;
  onToggleLikePost: (postId: string) => void;
  onToggleBookmarkPost: (postId: string) => void;
  onReplyPost: (postId: string, text: string) => void;
  onSendToAI: (prompt: string) => void;
}

const PLAZA_ASSET = `${TEACHER_ASSET_BASE}/plaza`;

interface FeedPostItem {
  id: string;
  author: string;
  school: string;
  time: string;
  avatar: string;
  paragraphs: string[];
  attachment?: { name: string; size: string; ext: 'PDF' };
  gallery?: string[];
  topicQuote?: { title: string; countText: string };
  likes: number;
  liked?: boolean;
  comments: { author: string; text: string; time: string }[];
  commentCount: number;
}

interface SharedResourceItem {
  id: string;
  title: string;
  ext: 'PDF' | 'PPTX' | 'XLSX';
  size: string;
  author: string;
  school?: string;
  time?: string;
  avatar?: string;
  cover?: string;
  featured?: boolean;
  recentHeadline?: string;
  summary: string;
  bookmarked?: boolean;
}

interface EssayArticleItem {
  id: string;
  title: string;
  author: string;
  avatar: string;
  category: string;
  readTime: string;
  excerpt: string;
  cover: string;
  featured?: boolean;
  fullText: string[];
}

interface TopicDiscussionItem {
  id: string;
  title: string;
  quoteAuthor: string;
  quoteAvatar: string;
  quoteText: string;
  count: number;
  updatedAt: string;
  followUpdatedAt?: string;
  newReplies?: number;
  followed?: boolean;
  replies: { author: string; avatar: string; text: string; time: string }[];
}

const INITIAL_FEED: FeedPostItem[] = [
  {
    id: 'fp-1',
    author: '李思瑶',
    school: '浙江大学',
    time: '2 小时前',
    avatar: `${PLAZA_ASSET}/avatar-li.png`,
    paragraphs: [
      '分享一份《戴维南定理的实验教学设计》，在本学期的实验课中效果很好，学生的理解明显更深入了。附上教学设计和实验指导书，欢迎交流 🤝',
    ],
    attachment: { name: '戴维南定理实验教学设计.pdf', size: '3.4 MB', ext: 'PDF' },
    gallery: [
      `${PLAZA_ASSET}/feed-lab-1.jpg`,
      `${PLAZA_ASSET}/feed-lab-2.jpg`,
      `${PLAZA_ASSET}/feed-lab-3.jpg`,
      `${PLAZA_ASSET}/feed-lab-4.jpg`,
    ],
    likes: 126,
    commentCount: 28,
    comments: [
      { author: '张晓东 · 清华大学', text: '实验前先让学生画预测曲线这一步特别扎实，下周我也试一下！', time: '1 小时前' },
    ],
  },
  {
    id: 'fp-2',
    author: '张晓东',
    school: '清华大学',
    time: '5 小时前',
    avatar: `${PLAZA_ASSET}/avatar-zhang.png`,
    paragraphs: [
      '课堂互动的小技巧：在讲解等效电路时，我尝试让学生先分组讨论再汇报，课堂参与度提升了很多，推荐大家试试！',
      '你们在课堂上还有哪些提高互动的好方法？',
    ],
    topicQuote: { title: '课堂互动有哪些有效方法？', countText: '326 人参与讨论' },
    likes: 86,
    commentCount: 43,
    comments: [
      { author: '王睿 · 上海交通大学', text: '可以先投屏两份匿名学生手写电路图让大家找错，气氛瞬间起来。', time: '3 小时前' },
    ],
  },
];

const INITIAL_RESOURCES: SharedResourceItem[] = [
  {
    id: 'pr-1',
    title: '戴维南定理实验教学设计',
    ext: 'PDF',
    size: '3.4 MB',
    author: '李思瑶',
    cover: `${PLAZA_ASSET}/res-cover-1.jpg`,
    featured: true,
    summary: '包含实验前预测单、实验台安全核查清单、示波器波形对照与课后偏差复盘表。',
  },
  {
    id: 'pr-2',
    title: '等效电路课堂演示',
    ext: 'PPTX',
    size: '5.2 MB',
    author: '张晓东',
    cover: `${PLAZA_ASSET}/res-cover-2.jpg`,
    featured: true,
    summary: '手绘分步演示单口网络等效为 Vth 与 Rth 的完整推导，含受控源外加测试电源案例。',
  },
  {
    id: 'pr-3',
    title: '实验数据记录模板',
    ext: 'XLSX',
    size: '24 KB',
    author: '王睿',
    cover: `${PLAZA_ASSET}/res-cover-3.jpg`,
    featured: true,
    summary: '内置 U(V)、I(mA) 自动计算等效内阻 R(Ω) 与线性回归斜率误差分析公式。',
  },
  {
    id: 'pr-4',
    title: '《含源二端网络的等效变换》备课素材包',
    recentHeadline: '分享《含源二端网络的等效变换》备课素材包',
    ext: 'PDF',
    size: '8.7 MB',
    author: '李思瑶',
    school: '浙江大学',
    time: '2 小时前',
    avatar: `${PLAZA_ASSET}/avatar-li.png`,
    summary: '汇总 6 道含受控源经典例题、错因归类及 10 分钟随堂微测对照题。',
  },
  {
    id: 'pr-5',
    title: '《电路实验安全与规范》课件',
    recentHeadline: '更新了《电路实验安全与规范》课件',
    ext: 'PPTX',
    size: '10.2 MB',
    author: '张晓东',
    school: '清华大学',
    time: '5 小时前',
    avatar: `${PLAZA_ASSET}/avatar-zhang.png`,
    summary: '新增直流电源限流保护演示与万用表电流挡防烧保险丝警示案例。',
  },
];

const INITIAL_ESSAYS: EssayArticleItem[] = [
  {
    id: 'es-1',
    title: '先预测，再接线：一堂等效电路实验课的复盘',
    author: '李思瑶',
    avatar: `${PLAZA_ASSET}/avatar-li.png`,
    category: '实验教学',
    readTime: '6分钟阅读',
    excerpt: '接线前先画出预测曲线，再用实测结果解释偏差。',
    cover: `${PLAZA_ASSET}/exp-hero.jpg`,
    featured: true,
    fullText: [
      '过去上《戴维南等效电路》实验课时，许多学生一进实验室就忙着插线、读数、填表，测完却说不清为什么测出的开路电压和理论值差了 0.3V。',
      '本学期我做了一个小改动：在通电前 8 分钟，要求每组在实验本上先用蓝色笔画出预测的 I-V 外特性曲线，标出纵截距 Uoc 与斜率 -Rth，再用红笔叠加实测数据点。',
      '当两条线出现肉眼可见的偏离时，学生会主动追问电源内阻、导线接触电阻与仪表内阻的影响，整堂课从“按步骤照做”真正变成了“带着假设去验证”。',
    ],
  },
  {
    id: 'es-2',
    title: '让小组讨论真正发生的三个提问',
    author: '张晓东',
    avatar: `${PLAZA_ASSET}/avatar-zhang.png`,
    category: '实验教学',
    readTime: '5分钟阅读',
    excerpt: '用三个递进式问题把沉默的课堂变成高质量的同伴互证。',
    cover: `${PLAZA_ASSET}/exp-thumb-1.jpg`,
    fullText: [
      '课堂小组讨论流于形式，往往是因为问题太宽泛。现在我只把三个问题写在白板上：① 现象说明什么？② 可能的原因有哪些？③ 如何验证你的判断？',
      '每个小组必须在 4 分钟内完成一页手写图并推选一名同学陈述，讨论密度和有效发问率提升了两倍以上。',
    ],
  },
  {
    id: 'es-3',
    title: '我怎样讲清独立源置零',
    author: '王睿',
    avatar: `${PLAZA_ASSET}/avatar-wang.png`,
    category: '电路教学',
    readTime: '6分钟阅读',
    excerpt: '用左右并置的拓扑对照图消除电压源短路、电流源开路的混淆。',
    cover: `${PLAZA_ASSET}/exp-thumb-2.jpg`,
    fullText: [
      '学生最容易在求戴维南等效电阻时把电压源误开路或把受控源一并置零。我坚持把原网络与置零后网络左右并排画在同一视野里，并用虚线框标出“零值电压源=导线、零值电流源=断路”。',
      '配合一道含受控源的对照微测，学生对独立源与受控源物理本质的区分立刻清晰很多。',
    ],
  },
];

const INITIAL_TOPICS: TopicDiscussionItem[] = [
  {
    id: 'tp-1',
    title: '如何提升电路课的课堂互动？',
    quoteAuthor: '李思瑶',
    quoteAvatar: `${PLAZA_ASSET}/avatar-li.png`,
    quoteText: '我让学生先独立画图，再和同桌交换解释。',
    count: 326,
    updatedAt: '10 分钟前更新',
    replies: [
      { author: '李思瑶 · 浙江大学', avatar: `${PLAZA_ASSET}/avatar-li.png`, text: '我让学生先独立画图，再和同桌交换解释。', time: '10 分钟前' },
      { author: '张晓东 · 清华大学', avatar: `${PLAZA_ASSET}/avatar-zhang.png`, text: '先匿名投屏两份典型错解，再由大家投票找第一个出错步骤，参与度很高。', time: '28 分钟前' },
    ],
  },
  {
    id: 'tp-2',
    title: '虚拟仿真实验的教学效果如何？',
    quoteAuthor: '王睿',
    quoteAvatar: `${PLAZA_ASSET}/avatar-wang.png`,
    quoteText: '我们用虚拟仿真做预实验，学生对原理的理解更直观了，实验操作也更规范。',
    count: 218,
    updatedAt: '2 小时前更新',
    followUpdatedAt: '10 分钟前更新',
    newReplies: 5,
    followed: true,
    replies: [
      { author: '王睿 · 上海交通大学', avatar: `${PLAZA_ASSET}/avatar-wang.png`, text: '我们用虚拟仿真做预实验，学生对原理的理解更直观了，实验操作也更规范。', time: '2 小时前' },
    ],
  },
  {
    id: 'tp-3',
    title: '电路课程的考核方式如何优化？',
    quoteAuthor: '陈晨',
    quoteAvatar: `${PLAZA_ASSET}/avatar-chen.png`,
    quoteText: '我在期末考核中加入了实验设计与数据分析，能更全面地反映学生的能力。',
    count: 176,
    updatedAt: '5 小时前更新',
    followUpdatedAt: '2 小时前更新',
    newReplies: 3,
    followed: true,
    replies: [
      { author: '陈晨 · 南京大学', avatar: `${PLAZA_ASSET}/avatar-chen.png`, text: '我在期末考核中加入了实验设计与数据分析，能更全面地反映学生的能力。', time: '5 小时前' },
    ],
  },
];

const RECOMMENDED_TEACHERS = [
  { id: 'rt-1', name: '王睿', school: '上海交通大学', field: '电路原理 · 教学设计', avatar: `${PLAZA_ASSET}/avatar-wang.png` },
  { id: 'rt-2', name: '陈晨', school: '南京大学', field: '实验教学 · 课程实践', avatar: `${PLAZA_ASSET}/avatar-chen.png` },
  { id: 'rt-3', name: '李思瑶', school: '浙江大学', field: '戴维南实验 · 混合教学', avatar: `${PLAZA_ASSET}/avatar-li.png` },
  { id: 'rt-4', name: '张晓东', school: '清华大学', field: '课堂互动 · 翻转教学', avatar: `${PLAZA_ASSET}/avatar-zhang.png` },
];

const TAB_CONFIG: Record<PlazaTabKey, { label: string; placeholder: string; cta: string }> = {
  feed: { label: '动态', placeholder: '搜索动态、资源或教师', cta: '发布动态' },
  resources: { label: '资源', placeholder: '搜索共享资源', cta: '分享资源' },
  essays: { label: '经验', placeholder: '搜索教学经验', cta: '写经验' },
  topics: { label: '话题', placeholder: '搜索教研话题', cta: '发起话题' },
};

const FileTypeTile: React.FC<{ ext: 'PDF' | 'PPTX' | 'XLSX'; size?: 'sm' | 'md' }> = ({ ext, size = 'md' }) => {
  const isSm = size === 'sm';
  const dim = isSm ? 'w-[22px] h-[24px] rounded-[5px] text-[10px]' : 'w-[34px] h-[36px] rounded-[8px] text-[13px]';
  if (ext === 'PDF') {
    return (
      <span
        className={`${dim} bg-[#E5695E] text-white font-bold inline-flex items-center justify-center shrink-0 shadow-2xs`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 20 20" className={isSm ? 'w-3.5 h-3.5' : 'w-4.5 h-4.5'} fill="none">
          <path
            d="M10 4.5C9 7.8 7.5 11.4 5.2 13.8C7.8 12.6 11.8 11.8 14.8 12.6C12.2 10.6 10.6 7.4 10 4.5Z"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  if (ext === 'PPTX') {
    return (
      <span
        className={`${dim} bg-[#E87A3F] text-white font-bold inline-flex items-center justify-center shrink-0 shadow-2xs`}
      >
        P
      </span>
    );
  }
  return (
    <span
      className={`${dim} bg-[#419B62] text-white font-bold inline-flex items-center justify-center shrink-0 shadow-2xs`}
    >
      X
    </span>
  );
};

export const PlazaView: React.FC<PlazaViewProps> = ({
  state,
  initialQuery = '',
  initialTab = 'feed',
  onCreatePost,
  onSendToAI,
}) => {
  const [activeTab, setActiveTab] = useState<PlazaTabKey>(initialTab);
  const [search, setSearch] = useState(initialQuery);
  const [feedPosts, setFeedPosts] = useState<FeedPostItem[]>(INITIAL_FEED);
  const [resources, setResources] = useState<SharedResourceItem[]>(INITIAL_RESOURCES);
  const [essays, setEssays] = useState<EssayArticleItem[]>(INITIAL_ESSAYS);
  const [topics, setTopics] = useState<TopicDiscussionItem[]>(INITIAL_TOPICS);

  const [followedIds, setFollowedIds] = useState<Record<string, boolean>>({});
  const [recOffset, setRecOffset] = useState(0);
  const [openCommentPostId, setOpenCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  // Resource filters
  const [resTypeFilter, setResTypeFilter] = useState<'all' | 'PDF' | 'PPTX' | 'XLSX'>('all');
  const [resMenuOpen, setResMenuOpen] = useState<null | 'type' | 'subject' | 'sort'>(null);
  const [resSubject, setResSubject] = useState('学科方向');
  const [resSort, setResSort] = useState('最近更新');
  const [topicSort, setTopicSort] = useState<'recent' | 'hot'>('recent');

  // Modals
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeTitle, setComposeTitle] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [previewResource, setPreviewResource] = useState<SharedResourceItem | null>(null);
  const [readingEssay, setReadingEssay] = useState<EssayArticleItem | null>(null);
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [topicReplyDraft, setTopicReplyDraft] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2300);
  };

  const teacherDisplayName = state.opsConfig.teacherName || '周明远';

  const visibleFeed = useMemo(() => {
    if (!search.trim()) return feedPosts;
    const q = search.trim().toLowerCase();
    return feedPosts.filter(
      (p) =>
        p.author.toLowerCase().includes(q) ||
        p.school.toLowerCase().includes(q) ||
        p.paragraphs.some((t) => t.toLowerCase().includes(q)) ||
        p.attachment?.name.toLowerCase().includes(q)
    );
  }, [feedPosts, search]);

  const featuredResources = useMemo(() => {
    return resources.filter((r) => {
      if (!r.featured) return false;
      if (resTypeFilter !== 'all' && r.ext !== resTypeFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!r.title.toLowerCase().includes(q) && !r.author.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [resources, resTypeFilter, search]);

  const recentResources = useMemo(() => {
    return resources.filter((r) => {
      if (r.featured) return false;
      if (resTypeFilter !== 'all' && r.ext !== resTypeFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!r.title.toLowerCase().includes(q) && !r.author.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [resources, resTypeFilter, search]);

  const visibleEssays = useMemo(() => {
    if (!search.trim()) return essays;
    const q = search.trim().toLowerCase();
    return essays.filter((e) => e.title.toLowerCase().includes(q) || e.author.toLowerCase().includes(q));
  }, [essays, search]);

  const visibleTopics = useMemo(() => {
    const base = search.trim()
      ? topics.filter((t) => t.title.includes(search.trim()) || t.quoteText.includes(search.trim()))
      : topics;
    return topicSort === 'hot' ? [...base].sort((a, b) => b.count - a.count) : base;
  }, [topics, search, topicSort]);

  const activeTopic = topics.find((t) => t.id === activeTopicId) || null;
  const shownTeachers = [
    RECOMMENDED_TEACHERS[recOffset % RECOMMENDED_TEACHERS.length],
    RECOMMENDED_TEACHERS[(recOffset + 1) % RECOMMENDED_TEACHERS.length],
  ];

  const handleComposeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = composeTitle.trim();
    const body = composeBody.trim();
    if (!title && !body) return;

    if (activeTab === 'feed') {
      setFeedPosts((prev) => [
        {
          id: `fp-${Date.now()}`,
          author: teacherDisplayName,
          school: '本校 · 电气学院',
          time: '刚刚',
          avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
          paragraphs: [body || title],
          likes: 1,
          liked: true,
          commentCount: 0,
          comments: [],
        },
        ...prev,
      ]);
      onCreatePost({ topic: '教法共创', chapter: '第 4 章', title: title || body.slice(0, 18), content: body || title });
      triggerToast('已发布教研动态');
    } else if (activeTab === 'resources') {
      setResources((prev) => [
        ...prev,
        {
          id: `pr-${Date.now()}`,
          title: title || '新共享电路讲义',
          recentHeadline: `分享《${title || '新共享电路讲义'}》教学资料`,
          ext: 'PDF',
          size: '4.2 MB',
          author: teacherDisplayName,
          school: '本校',
          time: '刚刚',
          avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
          summary: body || '教师刚刚分享的课堂备课与实验资料。',
        },
      ]);
      triggerToast('已分享至教研广场资源库');
    } else if (activeTab === 'essays') {
      setEssays((prev) => [
        ...prev,
        {
          id: `es-${Date.now()}`,
          title: title || '电路原理实验课堂教学复盘',
          author: teacherDisplayName,
          avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
          category: '电路教学',
          readTime: '5分钟阅读',
          excerpt: body || '结合学生高频错点重构板书与随堂微测节奏。',
          cover: `${PLAZA_ASSET}/exp-thumb-2.jpg`,
          fullText: [body || '结合学生高频错点重构板书与随堂微测节奏，课堂反馈显著改善。'],
        },
      ]);
      triggerToast('已发布教学经验文章');
    } else {
      setTopics((prev) => [
        {
          id: `tp-${Date.now()}`,
          title: title || '如何设计一阶电路暂态过程的随堂实验？',
          quoteAuthor: teacherDisplayName,
          quoteAvatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
          quoteText: body || '欢迎同行分享你在这一章的实验演示或微测技巧。',
          count: 1,
          updatedAt: '刚刚更新',
          followed: true,
          newReplies: 1,
          replies: [
            {
              author: `${teacherDisplayName} · 本校`,
              avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
              text: body || '欢迎同行分享你在这一章的实验演示或微测技巧。',
              time: '刚刚',
            },
          ],
        },
        ...prev,
      ]);
      triggerToast('已发起新教研话题');
    }

    setComposeTitle('');
    setComposeBody('');
    setComposeOpen(false);
  };

  const handleSendTopicReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic || !topicReplyDraft.trim()) return;
    const text = topicReplyDraft.trim();
    setTopics((prev) =>
      prev.map((t) =>
        t.id === activeTopic.id
          ? {
              ...t,
              count: t.count + 1,
              updatedAt: '刚刚更新',
              replies: [
                {
                  author: `${teacherDisplayName} · 教师`,
                  avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
                  text,
                  time: '刚刚',
                },
                ...t.replies,
              ],
            }
          : t
      )
    );
    setTopicReplyDraft('');
    triggerToast('回复已发布至讨论区');
  };

  const tabMeta = TAB_CONFIG[activeTab];

  return (
    <div className="min-h-full w-full flex flex-col relative">
      {toast && (
        <div className="fixed top-5 right-8 z-50 px-4 py-2 rounded-full bg-[#1C1F36]/92 text-white text-[13px] shadow-lg view-enter pointer-events-none">
          {toast}
        </div>
      )}

      {/* ================================================================= */}
      {/* SHARED EDITORIAL TOP BAR: 动态 | 资源 | 经验 | 话题 + 搜索 + CTA  */}
      {/* ================================================================= */}
      <header className="h-[68px] shrink-0 px-8 xl:px-10 border-b border-[#EFECEB] bg-[#FBF9FC]/85 flex items-center justify-between gap-6">
        <nav className="flex items-center gap-9 h-full" aria-label="教研广场标签">
          {(['feed', 'resources', 'essays', 'topics'] as const).map((key) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveTab(key);
                  setResMenuOpen(null);
                }}
                className={`relative h-full inline-flex items-center text-[16.5px] cursor-pointer transition-colors whitespace-nowrap ${
                  active ? 'text-[#524AD6] font-semibold' : 'text-[#35384D] hover:text-[#181B32] font-normal'
                }`}
              >
                <span>{TAB_CONFIG[key].label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-t-full bg-[#6659E6]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3.5 shrink-0">
          <div className="w-[248px] xl:w-[272px] h-[40px] px-4 rounded-full bg-white/85 border border-[#ECEAF3] flex items-center gap-2.5">
            <Search size={16} strokeWidth={1.7} className="text-[#787B90] shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tabMeta.placeholder}
              className="w-full bg-transparent text-[14px] text-[#1A1D32] placeholder:text-[#8E90A4] outline-none"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="text-[#8E90A4] cursor-pointer">
                <X size={13.5} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="h-[40px] px-5 rounded-[12px] text-white text-[14.5px] font-medium inline-flex items-center gap-1.5 shadow-[0_8px_18px_-8px_rgba(98,86,232,0.52)] hover:brightness-105 cursor-pointer transition-all whitespace-nowrap"
            style={{ background: 'linear-gradient(95deg, #7A70F0 0%, #6356E4 100%)' }}
          >
            <Plus size={16} strokeWidth={2.1} />
            <span>{tabMeta.cta}</span>
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* TAB 1: 动态 (Feed + Motto Card + 热门话题 + 推荐教师)              */}
      {/* ================================================================= */}
      {activeTab === 'feed' && (
        <div className="flex-1 px-8 xl:px-10 py-6 grid grid-cols-12 gap-6 items-start">
          {/* Left Main Feed Stream */}
          <div className="col-span-12 lg:col-span-8 rounded-[18px] bg-white/95 border border-[#F2EFF7] shadow-[0_8px_28px_-18px_rgba(38,40,84,0.12)] divide-y divide-[#F2F0F7]">
            {visibleFeed.map((post) => (
              <article key={post.id} className="p-6">
                {/* Author Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={post.avatar}
                      alt={post.author}
                      className="w-[42px] h-[42px] rounded-full object-cover shrink-0 select-none"
                      draggable={false}
                    />
                    <div className="leading-tight">
                      <div className="text-[15.5px]">
                        <span className="font-semibold text-[#181B32]">{post.author}</span>
                        <span className="text-[#5C5F73]"> · {post.school}</span>
                      </div>
                      <div className="text-[12.5px] text-[#8E90A4] mt-1">{post.time}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="更多操作"
                    onClick={() => triggerToast(`已复制 ${post.author} 的教研动态链接`)}
                    className="p-1 text-[#B2B0C0] hover:text-[#55586E] cursor-pointer"
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </div>

                {/* Indented Post Body */}
                <div className="pl-[54px] mt-2.5">
                  <div className="space-y-2 text-[15px] leading-[1.68] text-[#22253A]">
                    {post.paragraphs.map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>

                  {/* Attachment Card */}
                  {post.attachment && (
                    <button
                      type="button"
                      onClick={() => setPreviewResource(resources[0])}
                      className="mt-3.5 w-full px-4 py-3 rounded-[12px] bg-[#FBF7F8] hover:bg-[#F7F3F9] border border-[#F3EDF2] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
                    >
                      <FileTypeTile ext={post.attachment.ext} />
                      <div className="min-w-0 leading-tight">
                        <div className="text-[15px] font-semibold text-[#1A1D32] truncate">{post.attachment.name}</div>
                        <div className="text-[12.5px] text-[#888A9E] mt-1">{post.attachment.size}</div>
                      </div>
                    </button>
                  )}

                  {/* 4-Photo Lab Gallery */}
                  {post.gallery && (
                    <div className="mt-3.5 grid grid-cols-4 gap-2.5">
                      {post.gallery.map((src, idx) => (
                        <button
                          key={src}
                          type="button"
                          onClick={() => setLightboxImg(src)}
                          className="rounded-[10px] overflow-hidden h-[82px] xl:h-[90px] cursor-pointer hover:opacity-92 transition-opacity"
                        >
                          <img
                            src={src}
                            alt={`实验照片 ${idx + 1}`}
                            className="w-full h-full object-cover select-none"
                            draggable={false}
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Embedded Topic Link Card */}
                  {post.topicQuote && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('topics')}
                      className="mt-3.5 w-full px-4 py-3.5 rounded-[12px] bg-[#F5F3FC] hover:bg-[#EEEBF9] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-[34px] h-[34px] rounded-[10px] bg-[#EAE6FA] text-[#5B4EE0] flex items-center justify-center shrink-0">
                          <AskAfterBellNavIcon size={18} strokeWidth={1.7} />
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div className="text-[15px] font-semibold text-[#181B32] truncate">
                            {post.topicQuote.title}
                          </div>
                          <div className="text-[12.5px] text-[#7D8094] mt-1">{post.topicQuote.countText}</div>
                        </div>
                      </div>
                      <ChevronRight size={17} className="text-[#52556B] shrink-0" />
                    </button>
                  )}

                  {/* Engagement Footer */}
                  <div className="mt-4 pt-1 flex items-center justify-between text-[14px] text-[#55586E]">
                    <div className="flex items-center gap-9">
                      <button
                        type="button"
                        onClick={() =>
                          setFeedPosts((prev) =>
                            prev.map((item) =>
                              item.id === post.id
                                ? {
                                    ...item,
                                    liked: !item.liked,
                                    likes: item.liked ? item.likes - 1 : item.likes + 1,
                                  }
                                : item
                            )
                          )
                        }
                        className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#D94E5A] transition-colors tabular-nums"
                      >
                        <Heart
                          size={16.5}
                          strokeWidth={1.75}
                          className="text-[#E05E68]"
                          fill={post.liked ? '#E05E68' : 'none'}
                        />
                        <span>{post.likes}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setOpenCommentPostId((cur) => (cur === post.id ? null : post.id))}
                        className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#5B4EE0] transition-colors tabular-nums"
                      >
                        <MessageSquare size={16} strokeWidth={1.65} />
                        <span>{post.commentCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => triggerToast('已复制该教研动态链接，可分享至教研组')}
                        className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#5B4EE0] transition-colors"
                      >
                        <Share2 size={15.5} strokeWidth={1.65} />
                        <span>分享</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      aria-label="更多"
                      onClick={() => onSendToAI(`参考 ${post.author} 老师的分享「${post.paragraphs[0]}」，帮我梳理一份适配电气2401班的教研笔记。`)}
                      className="p-1 text-[#52556B] hover:text-[#5B4EE0] cursor-pointer"
                      title="交给 AI 助教整理要点"
                    >
                      <MoreHorizontal size={18} />
                    </button>
                  </div>

                  {/* Expandable Inline Comment Thread */}
                  {openCommentPostId === post.id && (
                    <div className="mt-3.5 pt-3.5 border-t border-[#F2F0F7] space-y-2.5 view-enter">
                      {post.comments.map((c, idx) => (
                        <div key={idx} className="px-3.5 py-2.5 rounded-[10px] bg-[#F8F7FC] text-[13px]">
                          <span className="font-semibold text-[#1D2035]">{c.author}：</span>
                          <span className="text-[#4E5166]">{c.text}</span>
                          <span className="text-[11.5px] text-[#9A9CAE] ml-2">{c.time}</span>
                        </div>
                      ))}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!commentDraft.trim()) return;
                          setFeedPosts((prev) =>
                            prev.map((item) =>
                              item.id === post.id
                                ? {
                                    ...item,
                                    commentCount: item.commentCount + 1,
                                    comments: [
                                      ...item.comments,
                                      { author: `${teacherDisplayName} · 本校`, text: commentDraft.trim(), time: '刚刚' },
                                    ],
                                  }
                                : item
                            )
                          );
                          setCommentDraft('');
                          triggerToast('评论已发布');
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          placeholder="写下你的教研交流想法…"
                          className="flex-1 h-9 px-3.5 rounded-full bg-[#F5F4FA] text-[13px] outline-none focus:ring-1 focus:ring-[#6659E6]"
                        />
                        <button
                          type="submit"
                          className="h-9 px-4 rounded-full bg-[#6659E6] text-white text-[12.5px] font-medium cursor-pointer"
                        >
                          回复
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>

          {/* Right Rail: Motto + 热门话题 + 推荐教师 */}
          <aside className="col-span-12 lg:col-span-4 space-y-5">
            {/* Editorial Motto Card with Sunlit Plant & Curved Lavender Ribbon */}
            <div
              className="rounded-[18px] relative overflow-hidden px-6 py-6 min-h-[112px] flex flex-col justify-center border border-white shadow-[0_8px_24px_-16px_rgba(62,56,112,0.14)]"
              style={{
                background: 'linear-gradient(110deg, #FBF8F7 0%, #FAF7FA 62%, #F4F1FA 100%)',
              }}
            >
              <img
                src={`${PLAZA_ASSET}/motto-plant-ribbon.png`}
                alt=""
                aria-hidden="true"
                className="pointer-events-none select-none absolute right-0 top-0 h-full w-[52%] object-cover object-right"
                draggable={false}
              />
              <div className="relative z-10">
                <div className="text-[21px] font-bold text-[#181B32] leading-snug">在教学中相遇</div>
                <div className="text-[13.5px] text-[#66697E] mt-1.5">与优秀的同行一起成长</div>
              </div>
            </div>

            {/* 热门话题 Card */}
            <div className="rounded-[18px] bg-white/95 border border-[#F2EFF7] p-5 shadow-[0_8px_24px_-18px_rgba(38,40,84,0.1)]">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[17.5px] font-bold text-[#181B32]">热门话题</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('topics')}
                  className="text-[13.5px] font-medium text-[#524AD6] hover:text-[#3A33B6] inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <span>查看更多</span>
                  <ArrowRight size={13.5} />
                </button>
              </div>
              <div className="space-y-4">
                {topics.slice(0, 3).map((tp) => (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => {
                      setActiveTab('topics');
                      setActiveTopicId(tp.id);
                    }}
                    className="w-full flex items-start gap-2.5 text-left group cursor-pointer"
                  >
                    <CircleDot size={16} strokeWidth={1.65} className="text-[#6E7186] mt-0.5 shrink-0" />
                    <div className="min-w-0 leading-snug">
                      <div className="text-[14.5px] font-medium text-[#22253A] group-hover:text-[#5B4EE0] transition-colors">
                        {tp.title}
                      </div>
                      <div className="text-[12.5px] text-[#8E90A4] mt-0.5 tabular-nums">{tp.count} 条讨论</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 推荐教师 Card */}
            <div className="rounded-[18px] bg-white/95 border border-[#F2EFF7] p-5 shadow-[0_8px_24px_-18px_rgba(38,40,84,0.1)]">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[17.5px] font-bold text-[#181B32]">推荐教师</h2>
                <button
                  type="button"
                  onClick={() => setRecOffset((v) => v + 2)}
                  className="text-[13.5px] font-medium text-[#524AD6] hover:text-[#3A33B6] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>换一批</span>
                  <RefreshCw size={13} />
                </button>
              </div>

              <div className="space-y-4">
                {shownTeachers.map((t) => {
                  const followed = !!followedIds[t.id];
                  return (
                    <div key={t.id} className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={t.avatar}
                          alt={t.name}
                          className="w-[38px] h-[38px] rounded-full object-cover shrink-0 select-none"
                          draggable={false}
                        />
                        <div className="min-w-0 leading-tight">
                          <div className="text-[14px] truncate">
                            <span className="font-semibold text-[#181B32]">{t.name}</span>
                            <span className="text-[#5C5F73]"> · {t.school}</span>
                          </div>
                          <div className="text-[12px] text-[#8E90A4] truncate mt-1">{t.field}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFollowedIds((prev) => ({ ...prev, [t.id]: !prev[t.id] }));
                          triggerToast(followed ? `已取消关注 ${t.name}` : `已关注 ${t.name} 老师`);
                        }}
                        className={`h-[30px] px-3.5 rounded-full text-[13px] font-medium shrink-0 cursor-pointer transition-colors ${
                          followed
                            ? 'bg-[#EFEFF5] text-[#6E7186]'
                            : 'bg-[#F0EEFC] hover:bg-[#E4E0FA] text-[#524AD6]'
                        }`}
                      >
                        {followed ? '已关注' : '关注'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: 资源 (Filters + 3 Cover Cards + 最近共享)                  */}
      {/* ================================================================= */}
      {activeTab === 'resources' && (
        <div className="flex-1 px-8 xl:px-10 py-5 flex flex-col">
          {/* Filter Pill Strip */}
          <div className="flex items-center gap-3 relative">
            {/* Filter 1: Type */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setResMenuOpen((m) => (m === 'type' ? null : 'type'))}
                className="h-[36px] px-4 rounded-full bg-white/90 border border-[#ECEAF3] text-[14px] text-[#30344A] inline-flex items-center gap-1.5 hover:border-[#D4D0EA] cursor-pointer"
              >
                <span>{resTypeFilter === 'all' ? '全部类型' : resTypeFilter}</span>
                <ChevronDown size={14} className="text-[#787B90]" />
              </button>
              {resMenuOpen === 'type' && (
                <div className="absolute left-0 mt-1.5 w-[132px] surface-elevated p-1.5 z-40 space-y-0.5 text-[13px]">
                  {(['all', 'PDF', 'PPTX', 'XLSX'] as const).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => {
                        setResTypeFilter(tp);
                        setResMenuOpen(null);
                      }}
                      className={`w-full px-3 py-1.5 rounded-[8px] text-left cursor-pointer ${
                        resTypeFilter === tp ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold' : 'hover:bg-[#F5F4FA]'
                      }`}
                    >
                      {tp === 'all' ? '全部类型' : tp}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Filter 2: Subject */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setResMenuOpen((m) => (m === 'subject' ? null : 'subject'))}
                className="h-[36px] px-4 rounded-full bg-white/90 border border-[#ECEAF3] text-[14px] text-[#30344A] inline-flex items-center gap-1.5 hover:border-[#D4D0EA] cursor-pointer"
              >
                <span>{resSubject}</span>
                <ChevronDown size={14} className="text-[#787B90]" />
              </button>
              {resMenuOpen === 'subject' && (
                <div className="absolute left-0 mt-1.5 w-[144px] surface-elevated p-1.5 z-40 space-y-0.5 text-[13px]">
                  {['学科方向', '电路原理', '实验教学', '模拟电子'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setResSubject(s);
                        setResMenuOpen(null);
                      }}
                      className={`w-full px-3 py-1.5 rounded-[8px] text-left cursor-pointer ${
                        resSubject === s ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold' : 'hover:bg-[#F5F4FA]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Filter 3: Sort */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setResMenuOpen((m) => (m === 'sort' ? null : 'sort'))}
                className="h-[36px] px-4 rounded-full bg-white/90 border border-[#ECEAF3] text-[14px] text-[#30344A] inline-flex items-center gap-1.5 hover:border-[#D4D0EA] cursor-pointer"
              >
                <span>{resSort}</span>
                <ChevronDown size={14} className="text-[#787B90]" />
              </button>
              {resMenuOpen === 'sort' && (
                <div className="absolute left-0 mt-1.5 w-[132px] surface-elevated p-1.5 z-40 space-y-0.5 text-[13px]">
                  {['最近更新', '最多收藏', '下载热门'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setResSort(s);
                        setResMenuOpen(null);
                      }}
                      className={`w-full px-3 py-1.5 rounded-[8px] text-left cursor-pointer ${
                        resSort === s ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold' : 'hover:bg-[#F5F4FA]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3-Column Featured Resource Cover Cards */}
          <div className="mt-5 grid grid-cols-3 gap-5">
            {featuredResources.map((res) => (
              <div
                key={res.id}
                className="rounded-[16px] bg-white border border-[#EFEDF6] overflow-hidden shadow-[0_8px_24px_-16px_rgba(38,40,84,0.12)] flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setPreviewResource(res)}
                  className="w-full h-[182px] xl:h-[196px] overflow-hidden cursor-pointer group"
                >
                  <img
                    src={res.cover}
                    alt={res.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300 select-none"
                    draggable={false}
                  />
                </button>

                <div className="px-4.5 py-4 flex items-center gap-3.5">
                  <FileTypeTile ext={res.ext} />
                  <div className="min-w-0 leading-tight">
                    <div className="text-[16.5px] font-bold text-[#181B32] truncate">{res.title}</div>
                    <div className="text-[13px] text-[#7D8094] mt-1 tabular-nums">
                      {res.ext} · {res.size} · {res.author}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#F2F0F7] grid grid-cols-2 divide-x divide-[#F2F0F7] h-[44px] text-[14px] text-[#4E5166]">
                  <button
                    type="button"
                    onClick={() => setPreviewResource(res)}
                    className="inline-flex items-center justify-center gap-1.5 hover:bg-[#FAF9FD] hover:text-[#524AD6] cursor-pointer transition-colors"
                  >
                    <Eye size={15.5} strokeWidth={1.65} />
                    <span>预览</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResources((prev) =>
                        prev.map((item) => (item.id === res.id ? { ...item, bookmarked: !item.bookmarked } : item))
                      );
                      triggerToast(res.bookmarked ? '已取消收藏' : `已收藏《${res.title}》到我的资源`);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 hover:bg-[#FAF9FD] hover:text-[#524AD6] cursor-pointer transition-colors"
                  >
                    <Star
                      size={15.5}
                      strokeWidth={1.65}
                      className={res.bookmarked ? 'text-[#E59C43]' : ''}
                      fill={res.bookmarked ? '#E59C43' : 'none'}
                    />
                    <span>{res.bookmarked ? '已收藏' : '收藏'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* 最近共享 List */}
          <div className="mt-7">
            <h2 className="text-[20px] font-bold text-[#181B32]">最近共享</h2>
            <div className="mt-3.5 divide-y divide-[#F1EFF6]">
              {recentResources.map((res) => (
                <div
                  key={res.id}
                  className="py-3.5 flex items-center justify-between gap-4 hover:bg-white/60 px-2 -mx-2 rounded-[12px] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={res.avatar}
                      alt={res.author}
                      className="w-[42px] h-[42px] rounded-full object-cover shrink-0 select-none"
                      draggable={false}
                    />
                    <div className="min-w-0 leading-snug">
                      <div className="text-[16px] font-semibold text-[#181B32] truncate">
                        {res.recentHeadline || res.title}
                      </div>
                      <div className="text-[13px] text-[#7D8094] mt-0.5">
                        {res.author} · {res.school} · {res.time}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-7 shrink-0 text-[14px] text-[#4E5166]">
                    <span className="inline-flex items-center gap-2 text-[#66697E] w-[138px] whitespace-nowrap tabular-nums">
                      <FileTypeTile ext={res.ext} size="sm" />
                      <span>
                        {res.ext} · {res.size}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => setPreviewResource(res)}
                      className="inline-flex items-center gap-1.5 hover:text-[#524AD6] cursor-pointer"
                    >
                      <Eye size={15.5} strokeWidth={1.65} />
                      <span>预览</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setResources((prev) =>
                          prev.map((item) => (item.id === res.id ? { ...item, bookmarked: !item.bookmarked } : item))
                        );
                        triggerToast(res.bookmarked ? '已取消收藏' : `已收藏 ${res.title}`);
                      }}
                      className="inline-flex items-center gap-1.5 hover:text-[#524AD6] cursor-pointer"
                    >
                      <Star
                        size={15.5}
                        strokeWidth={1.65}
                        className={res.bookmarked ? 'text-[#E59C43]' : ''}
                        fill={res.bookmarked ? '#E59C43' : 'none'}
                      />
                      <span>{res.bookmarked ? '已收藏' : '收藏'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: 经验 (Featured Hero Essay + 更多经验 Editorial List)        */}
      {/* ================================================================= */}
      {activeTab === 'essays' && (
        <div className="flex-1 px-8 xl:px-10 py-6 space-y-6">
          {/* Featured Hero Editorial Card */}
          {visibleEssays[0] && (
            <article className="rounded-[18px] bg-white border border-[#EFEDF6] shadow-[0_10px_28px_-18px_rgba(38,40,84,0.12)] overflow-hidden grid grid-cols-12 min-h-[282px] xl:min-h-[304px]">
              <div className="col-span-12 lg:col-span-6 p-7 xl:p-8 flex flex-col justify-between">
                <div>
                  <h1 className="text-[28px] xl:text-[31px] font-bold text-[#181B32] leading-[1.34] tracking-[-0.01em]">
                    {visibleEssays[0].title}
                  </h1>

                  <div className="mt-4 flex items-center gap-2.5 text-[14px] text-[#66697E]">
                    <img
                      src={visibleEssays[0].avatar}
                      alt={visibleEssays[0].author}
                      className="w-[34px] h-[34px] rounded-full object-cover shrink-0 select-none"
                      draggable={false}
                    />
                    <span className="font-semibold text-[#1E2035]">{visibleEssays[0].author}</span>
                    <span>
                      · {visibleEssays[0].category} · {visibleEssays[0].readTime}
                    </span>
                  </div>

                  <p className="mt-4 text-[15.5px] text-[#55586E] leading-relaxed">{visibleEssays[0].excerpt}</p>
                </div>

                <div className="pt-5">
                  <button
                    type="button"
                    onClick={() => setReadingEssay(visibleEssays[0])}
                    className="h-[38px] px-5.5 rounded-full bg-[#ECEAFD] hover:bg-[#E0DCFB] text-[#4C44B6] text-[14.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>阅读全文</span>
                    <ChevronRight size={15} strokeWidth={2} />
                  </button>
                </div>
              </div>

              <div className="col-span-12 lg:col-span-6 relative min-h-[220px]">
                <img
                  src={visibleEssays[0].cover}
                  alt={visibleEssays[0].title}
                  className="w-full h-full object-cover select-none"
                  draggable={false}
                />
              </div>
            </article>
          )}

          {/* 更多经验 */}
          <div className="space-y-4">
            <h2 className="text-[20px] font-bold text-[#181B32]">更多经验</h2>

            <div className="space-y-4">
              {visibleEssays.slice(1).map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => setReadingEssay(article)}
                  className="w-full rounded-[16px] bg-white border border-[#EFEDF6] hover:border-[#DCD8F2] px-6 py-4.5 shadow-[0_6px_22px_-16px_rgba(38,40,84,0.1)] flex items-center justify-between gap-6 text-left cursor-pointer transition-all group"
                >
                  <div className="min-w-0">
                    <h3 className="text-[20px] xl:text-[21px] font-bold text-[#181B32] group-hover:text-[#524AD6] transition-colors">
                      {article.title}
                    </h3>
                    <div className="mt-3.5 flex items-center gap-2.5 text-[14px] text-[#66697E]">
                      <img
                        src={article.avatar}
                        alt={article.author}
                        className="w-[34px] h-[34px] rounded-full object-cover shrink-0 select-none"
                        draggable={false}
                      />
                      <span className="font-semibold text-[#1E2035]">{article.author}</span>
                      <span>
                        · {article.category} · {article.readTime}
                      </span>
                    </div>
                  </div>

                  <img
                    src={article.cover}
                    alt={article.title}
                    className="w-[318px] xl:w-[348px] h-[98px] xl:h-[106px] rounded-[12px] object-cover shrink-0 select-none"
                    draggable={false}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: 话题 (正在讨论 + 我关注的话题)                              */}
      {/* ================================================================= */}
      {activeTab === 'topics' && (
        <div className="flex-1 px-8 xl:px-10 py-6 grid grid-cols-12 gap-6 items-start">
          {/* Left Main Card: 正在讨论 */}
          <div className="col-span-12 lg:col-span-8 rounded-[18px] bg-white border border-[#EFEDF6] p-6 shadow-[0_8px_28px_-18px_rgba(38,40,84,0.12)]">
            <div className="flex items-center justify-between pb-3 border-b border-[#F2F0F7]">
              <h2 className="text-[20px] font-bold text-[#181B32]">正在讨论</h2>
              <button
                type="button"
                onClick={() => setTopicSort((s) => (s === 'recent' ? 'hot' : 'recent'))}
                className="text-[14px] text-[#5C5F73] hover:text-[#181B32] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{topicSort === 'recent' ? '最近回复' : '讨论最热'}</span>
                <ChevronDown size={14.5} />
              </button>
            </div>

            <div className="divide-y divide-[#F2F0F7]">
              {visibleTopics.map((tp) => (
                <div key={tp.id} className="py-5 first:pt-4 last:pb-1">
                  <div className="flex items-center gap-3">
                    <span className="w-[30px] h-[30px] rounded-[9px] bg-[#F0EEFC] text-[#5B4EE0] flex items-center justify-center shrink-0">
                      <AskAfterBellNavIcon size={17} strokeWidth={1.7} />
                    </span>
                    <h3 className="text-[18.5px] font-bold text-[#181B32] leading-snug">{tp.title}</h3>
                  </div>

                  {/* Quote Strip */}
                  <div className="mt-3 ml-[42px] px-3.5 py-2.5 rounded-[11px] bg-[#F7F6FA] flex items-center gap-3">
                    <img
                      src={tp.quoteAvatar}
                      alt={tp.quoteAuthor}
                      className="w-[28px] h-[28px] rounded-full object-cover shrink-0 select-none"
                      draggable={false}
                    />
                    <p className="text-[14.5px] text-[#30344A] leading-snug">{tp.quoteText}</p>
                  </div>

                  {/* Footer Meta + 参与讨论 */}
                  <div className="mt-3.5 ml-[42px] flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 text-[13.5px] text-[#7D8094] tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare size={14.5} strokeWidth={1.65} />
                        <span>{tp.count} 条讨论</span>
                      </span>
                      <span className="text-[#DAD8E4]">|</span>
                      <span>{tp.updatedAt}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTopicId(tp.id)}
                      className="h-[34px] px-5 rounded-full bg-[#ECEAFD] hover:bg-[#DFDCFA] text-[#4C44B6] text-[14px] font-medium cursor-pointer transition-colors"
                    >
                      参与讨论
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Sidebar Card: 我关注的话题 */}
          <aside className="col-span-12 lg:col-span-4 rounded-[18px] bg-white border border-[#EFEDF6] p-5 shadow-[0_8px_24px_-18px_rgba(38,40,84,0.1)]">
            <h2 className="text-[19px] font-bold text-[#181B32] pb-2">我关注的话题</h2>
            <div className="divide-y divide-[#F2F0F7]">
              {topics
                .filter((t) => t.followed)
                .map((tp) => (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => setActiveTopicId(tp.id)}
                    className="w-full py-4 flex items-center justify-between gap-3 text-left group cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-[26px] h-[26px] rounded-[8px] bg-[#F0EEFC] text-[#5B4EE0] flex items-center justify-center shrink-0 mt-0.5">
                        <AskAfterBellNavIcon size={15} strokeWidth={1.7} />
                      </span>
                      <div className="min-w-0 leading-snug">
                        <div className="text-[14px] font-semibold text-[#181B32] group-hover:text-[#524AD6] whitespace-nowrap truncate transition-colors">
                          {tp.title}
                        </div>
                        <div className="text-[12px] text-[#7D8094] mt-1 tabular-nums whitespace-nowrap">
                          有 {tp.newReplies || 2} 条新回复 · {tp.followUpdatedAt || tp.updatedAt}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-[#8E90A4] shrink-0" />
                  </button>
                ))}
            </div>
          </aside>
        </div>
      )}

      {/* ================================================================= */}
      {/* INTERACTIVE MODALS (Compose / Lightbox / Preview / Essay / Topic) */}
      {/* ================================================================= */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setComposeOpen(false)}
        >
          <form
            onSubmit={handleComposeSubmit}
            className="surface-elevated view-enter w-full max-w-[480px] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">{tabMeta.cta}</h3>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            {activeTab !== 'feed' && (
              <input
                value={composeTitle}
                onChange={(e) => setComposeTitle(e.target.value)}
                placeholder="输入标题…"
                className="w-full h-10 px-3.5 rounded-[10px] border border-[#E2E0EC] bg-white text-[14px] outline-none focus:border-[#6659E6]"
              />
            )}
            <textarea
              rows={4}
              value={composeBody}
              onChange={(e) => setComposeBody(e.target.value)}
              placeholder="写下你的教学实践、心得或想和同行交流的问题…"
              className="w-full p-3.5 rounded-[10px] border border-[#E2E0EC] bg-white text-[14px] outline-none focus:border-[#6659E6]"
            />
            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="h-9 px-4 rounded-full border border-[#E4E2EC] text-[13px] text-[#4E5166] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-full bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
              >
                立即发布
              </button>
            </div>
          </form>
        </div>
      )}

      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/65 backdrop-blur-xs flex items-center justify-center p-6"
          onClick={() => setLightboxImg(null)}
        >
          <img
            src={lightboxImg}
            alt="实验原图预览"
            className="max-w-[760px] max-h-[80vh] rounded-[16px] shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {previewResource && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setPreviewResource(null)}
        >
          <div className="surface-elevated view-enter w-full max-w-[480px] p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <div className="flex items-center gap-3">
                <FileTypeTile ext={previewResource.ext} />
                <div>
                  <h3 className="text-[17px] font-bold text-[#181B32]">{previewResource.title}</h3>
                  <div className="text-[12.5px] text-[#7D8094]">
                    {previewResource.ext} · {previewResource.size} · {previewResource.author}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewResource(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            {previewResource.cover && (
              <img src={previewResource.cover} alt={previewResource.title} className="w-full h-[180px] rounded-[12px] object-cover" />
            )}
            <p className="text-[14px] text-[#4C4F64] leading-relaxed">{previewResource.summary}</p>
            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  triggerToast(`已收藏《${previewResource.title}》到我的资源`);
                  setPreviewResource(null);
                }}
                className="h-9 px-5 rounded-full bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
              >
                一键转存到我的资源
              </button>
            </div>
          </div>
        </div>
      )}

      {readingEssay && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setReadingEssay(null)}
        >
          <div
            className="surface-elevated view-enter w-full max-w-[600px] max-h-[82vh] flex flex-col p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EFECEB]">
              <div>
                <h3 className="teacher-editorial-serif text-[22px] font-bold text-[#181B32] leading-snug">
                  {readingEssay.title}
                </h3>
                <div className="mt-2 flex items-center gap-2 text-[13px] text-[#6E7186]">
                  <img src={readingEssay.avatar} alt={readingEssay.author} className="w-6 h-6 rounded-full" />
                  <span className="font-semibold text-[#1E2035]">{readingEssay.author}</span>
                  <span>
                    · {readingEssay.category} · {readingEssay.readTime}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReadingEssay(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto space-y-4 pr-1">
              <img src={readingEssay.cover} alt={readingEssay.title} className="w-full h-[210px] rounded-[12px] object-cover" />
              <div className="space-y-3 text-[15px] leading-[1.78] text-[#2C2F44]">
                {readingEssay.fullText.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTopic && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setActiveTopicId(null)}
        >
          <div
            className="surface-elevated view-enter w-full max-w-[540px] max-h-[80vh] flex flex-col p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <div>
                <h3 className="text-[18px] font-bold text-[#181B32]">{activeTopic.title}</h3>
                <div className="text-[12.5px] text-[#7D8094] mt-0.5">{activeTopic.count} 条讨论 · {activeTopic.updatedAt}</div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTopicId(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {activeTopic.replies.map((r, i) => (
                <div key={i} className="p-3.5 rounded-[12px] bg-[#F7F6FB] flex items-start gap-3">
                  <img src={r.avatar} alt={r.author} className="w-8 h-8 rounded-full shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#181B32]">
                      {r.author} <span className="font-normal text-[#8E90A4] ml-1.5">{r.time}</span>
                    </div>
                    <p className="text-[14px] text-[#35384D] mt-1 leading-relaxed">{r.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendTopicReply} className="flex items-center gap-2 pt-2 border-t border-[#EFECEB]">
              <input
                value={topicReplyDraft}
                onChange={(e) => setTopicReplyDraft(e.target.value)}
                placeholder="分享你的实践经验或观点…"
                className="flex-1 h-10 px-4 rounded-full bg-[#F5F4FA] text-[13.5px] outline-none focus:ring-1 focus:ring-[#6659E6]"
              />
              <button
                type="submit"
                className="h-10 px-4.5 rounded-full bg-[#6659E6] text-white text-[13.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send size={13.5} />
                <span>发送</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
