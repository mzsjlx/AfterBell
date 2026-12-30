import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext, Input, identifier, label, numberIn, page } from './academic-context';
import { AuthError } from './auth-store';
import { flag, text } from './paper-bank';
import { categories, densities, quietModes, statuses, type PreferenceDto } from './preference-types';
export { preferenceModels } from './preference-types';

export const preferenceReads = ['preference-get','preference-help','preference-tickets','preference-queue'];
export const preferenceWrites = ['preference-save','preference-vote','preference-submit','preference-handle'];

function option(value: unknown, choices: string[]) {
  if (typeof value !== 'string' || !choices.includes(value)) throw new BadRequestException();
  return value;
}
function article(value: unknown) {
  const item = articles.find(a => a.article === value);
  if (!item) throw new NotFoundException();
  return item;
}

async function readSettings(ctx: AcademicContext): Promise<PreferenceDto> {
  const {rows} = await ctx.db.query(`SELECT revision,message,lesson,task,quiet_mode AS "quietMode",
    quiet_start AS "quietStart",quiet_end AS "quietEnd",time_zone AS "timeZone",density,eye_care AS "eyeCare"
    FROM preference_versions WHERE workspace_id=$1 AND member_id=$2 ORDER BY revision DESC LIMIT 1`,
  [ctx.workspaceId,ctx.memberId]);
  return {
    feedbackEnabled: !ctx.personal,
    ...rows[0] ?? {
      revision:0,message:true,lesson:true,task:true,quietMode:'off',quietStart:1320,quietEnd:420,
      timeZone:'Asia/Shanghai',density:'standard',eyeCare:false,
    },
  };
}

// Start inclusive, end exclusive. Calculate from the instant in the member's
// IANA zone so overnight ranges also work on daylight-saving transitions.
export function quietAt(settings: Pick<PreferenceDto,'quietMode'|'quietStart'|'quietEnd'|'timeZone'>, now: Date) {
  if (settings.quietMode !== 'schedule') return false;
  const [hour, minute] = new Intl.DateTimeFormat('en-GB',{
    timeZone:settings.timeZone, hour:'2-digit',minute:'2-digit',hourCycle:'h23',
  }).format(now).split(':').map(Number);
  const local = hour*60 + minute;
  const {quietStart:start,quietEnd:end} = settings;
  return start < end ? local >= start && local < end : local >= start || local < end;
}

export async function reminderPolicy(ctx: AcademicContext) {
  const settings = await readSettings(ctx);
  const lessonOnly = settings.quietMode === 'lesson-only';
  return {
    message:settings.message && !lessonOnly, task:settings.task && !lessonOnly,
    lesson:settings.lesson, quiet:quietAt(settings,new Date()),
  };
}

async function save(ctx: AcademicContext, input: Input) {
  const current = await readSettings(ctx);
  const revision = numberIn(input.revision,0,2147483646);
  if (revision !== current.revision)
    throw new AuthError('PREFERENCE_CHANGED','设置已在另一设备修改，请刷新后核对。',409);
  const start = numberIn(input.quietStart,0,1439), end = numberIn(input.quietEnd,0,1439);
  if (start === end) throw new BadRequestException();
  const timeZone = label(input.timeZone);
  if (!/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(timeZone)) throw new BadRequestException();
  try { new Intl.DateTimeFormat('en-GB',{timeZone}); } catch { throw new BadRequestException(); }
  await ctx.db.query(`INSERT INTO preference_versions
    (workspace_id,member_id,revision,message,lesson,task,quiet_mode,quiet_start,quiet_end,time_zone,density,eye_care)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
  [ctx.workspaceId,ctx.memberId,revision+1,flag(input.message),flag(input.lesson),flag(input.task),
    option(input.quietMode,quietModes),start,end,timeZone,option(input.density,densities),flag(input.eyeCare)]);
  return { revision:revision+1 };
}

const articles = [
  ['join','课程与课堂','怎样加入课程？','在个人中心选择「加入课程」，输入教师发给你的选课邀请码。若课程不在当前学校，请先核对身份。'],
  ['checkin','课程与课堂','签到口令在哪里输入？','从课程进入正在进行的课堂，在签到窗口输入教师展示的四位口令。窗口关闭后请联系任课教师。'],
  ['draft','作业与成绩','换设备前如何保留作业草稿？','先等当前题目显示保存成功，再用相同身份打开作业。离线或上传失败时请保留当前页面，恢复联网后重新保存。'],
  ['grade','作业与成绩','已交卷却查不到成绩怎么办？','教师发布后才能查看成绩。打开「我的作业」进入已批改答卷，查看批阅与历史。退回的作业回到待提交列表。'],
  ['publish','作业与成绩','为什么确认评分后学生仍看不到？','在作业批阅页复核后还需发布成绩。班级总评需在成绩台账另行发布。'],
  ['reminders','消息与设置','免打扰会删除消息吗？','免打扰仅暂停提醒，不删除消息。跨午夜时段按设置中的时区计算，到结束时间恢复提醒。'],
  ['cache','消息与设置','清理缓存会删除作业吗？','清理仅涉及应用的静态图片和字体。聊天、答题草稿及待上传附件会保留。'],
  ['shared','消息与设置','在公共电脑上使用后如何退出？','登录时使用公共设备模式。离开前点击「退出登录」，也可以从登录设备管理中撤销其他会话。'],
].map(([article,section,title,answer]) => ({article,section,title,answer}));

async function help(ctx: AcademicContext, input: Input) {
  const { q } = page(input);
  const sections = [...new Set(articles.map(a=>a.section))];
  const section = input.section ? option(input.section,sections) : undefined;
  const {rows} = await ctx.db.query('SELECT article FROM support_votes WHERE workspace_id=$1 AND member_id=$2',
    [ctx.workspaceId,ctx.memberId]);
  const votes = new Set(rows.map(row=>row.article));
  const items = articles.filter(a=>(!section || section===a.section) &&
    (a.title+a.answer).toLocaleLowerCase().includes(q.toLocaleLowerCase()))
    .map(a=>({...a,helpful:votes.has(a.article)}));
  return {sections,items};
}

async function tickets(ctx: AcademicContext,input: Input,queue: boolean) {
  if (queue && ctx.role !== 'admin') throw new ForbiddenException();
  const {offset,limit} = page(input);
  if (limit>50) throw new BadRequestException();
  const status = input.status ? option(input.status,statuses) : null;
  // Never accept a requester id. Only school admins may switch to the
  // workspace queue, and even that response does not need names or IDs.
  const {rows} = await ctx.db.query(`WITH matches AS (
    SELECT t.id,t.created_at,coalesce(a.status,'submitted') AS status,coalesce(a.revision,0) AS revision
    FROM support_tickets t LEFT JOIN LATERAL (
      SELECT revision,status FROM support_actions WHERE workspace_id=t.workspace_id AND ticket_id=t.id
      ORDER BY revision DESC LIMIT 1
    ) a ON true WHERE t.workspace_id=$1 AND ($2::boolean OR t.member_id=$3)
    AND ($4::text IS NULL OR coalesce(a.status,'submitted')=$4)
  ), slice AS (
    SELECT * FROM matches ORDER BY created_at DESC,id LIMIT $5 OFFSET $6
  ) SELECT (SELECT count(*)::int FROM matches) AS total,
    ARRAY(SELECT json_build_object('ticketId',s.id,'createdAt',s.created_at,'category',t.category,
      'body',t.body,'article',t.article,'status',s.status,'revision',s.revision,
      'history',ARRAY(SELECT json_build_object('createdAt',a.created_at,'status',a.status,
        'revision',a.revision,'reply',a.reply) FROM support_actions a
        WHERE a.workspace_id=$1 AND a.ticket_id=s.id ORDER BY revision))
      FROM slice s JOIN support_tickets t ON t.workspace_id=$1 AND t.id=s.id
      ORDER BY s.created_at DESC,s.id) AS items`,
  [ctx.workspaceId,queue,ctx.memberId,status,limit,offset]);
  const {total,items} = rows[0];
  return {total,items:items.map((item:Input)=>({...item,source:articles.find(a=>a.article===item.article)?.title ?? null}))};
}

async function handle(ctx: AcademicContext,input: Input,replay?: Input) {
  if (ctx.role !== 'admin') throw new ForbiddenException();
  const ticketId = identifier(input.ticketId);
  const {rows} = await ctx.db.query(`SELECT coalesce(max(a.revision),0) AS revision FROM support_tickets t
    LEFT JOIN support_actions a ON a.workspace_id=t.workspace_id AND a.ticket_id=t.id
    WHERE t.workspace_id=$1 AND t.id=$2 GROUP BY t.id`,[ctx.workspaceId,ticketId]);
  if (!rows.length) throw new NotFoundException();
  if (replay) return replay;
  const revision = numberIn(input.revision,0,1);
  if (revision !== rows[0].revision) throw new AuthError('TICKET_CHANGED','反馈进度已更新，请刷新后查看。',409);
  const reply = text(input.reply ?? '',600,revision===1).trim();
  await ctx.db.query(`INSERT INTO support_actions (workspace_id,member_id,ticket_id,revision,status,reply)
    VALUES($1,$2,$3,$4,$5,$6)`,[ctx.workspaceId,ctx.memberId,ticketId,revision+1,statuses[revision+1],reply]);
  return {ticketId,revision:revision+1};
}

export async function preference(ctx: AcademicContext,action: string,input: Input,replay?: Input) {
  if (action==='preference-get') return readSettings(ctx);
  if (action==='preference-save') return replay ?? save(ctx,input);
  if (action==='preference-help') return help(ctx,input);
  if (action==='preference-vote') {
    const {article:id} = article(input.article);
    if (replay) return replay;
    await ctx.db.query(`INSERT INTO support_votes (workspace_id,member_id,article) VALUES($1,$2,$3)
      ON CONFLICT (workspace_id,member_id,article) DO NOTHING`,[ctx.workspaceId,ctx.memberId,id]);
    return {helpful:true};
  }
  if (ctx.personal) throw new ForbiddenException();
  if (action==='preference-tickets' || action==='preference-queue')
    return tickets(ctx,input,action==='preference-queue');
  if (action==='preference-handle') return handle(ctx,input,replay);
  if (action==='preference-submit') {
    const source = input.article==null ? null : article(input.article).article;
    if (replay) return replay;
    const {rows} = await ctx.db.query(`INSERT INTO support_tickets (workspace_id,member_id,category,article,body)
      VALUES($1,$2,$3,$4,$5) RETURNING id`,[ctx.workspaceId,ctx.memberId,option(input.category,categories),
      source,text(input.body,1500,true).trim()]);
    return {ticketId:rows[0].id,revision:0};
  }
  throw new NotFoundException();
}
