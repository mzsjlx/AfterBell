import { BookOpen, ChevronRight, Folder, NotebookPen, UsersRound } from 'lucide-react';
import type { Controls } from './auth';
import type { LessonList } from './lesson';
import type { MaterialList } from './material-api';
import { useMobileFeed } from './MobileFeed';
import { useAcademic, type Group, type Navigate, type Roster } from './study';
import './DesktopClassHub.css';

const ranges = ['<60', '60–69', '70–79', '80–89', '90+'];

// 1-02. Only an approved teaching group reaches this view. Both the chart and its
// drill-down use published marks from the same enrollment-aware roster endpoint.
export function DesktopClassHub({ auth, group, go }: { auth: Controls; group: Group; go: Navigate }) {
  const groupId = group.id;
  const roster = useAcademic<Roster>(auth, 'members', { groupId, metrics: true, limit: 1 });
  const history = useAcademic<LessonList>(auth, '/lessons/list', { groupId, history: true, limit: 1 });
  const library = useAcademic<MaterialList>(auth, '/materials/list', {
    groupId, library: 'course', orderBy: 'category', limit: 1,
  });
  const feed = useMobileFeed(auth, group, true);
  const summary = group.canPublish ? feed.summary : undefined;
  const percent = summary?.groupAssigned && summary.groupSubmitted != null
    ? Math.round(100 * summary.groupSubmitted / summary.groupAssigned) : null;
  const bands = roster.data?.bands;
  const peak = Math.max(1, ...bands ?? []);
  const errors = [roster, history, library, feed].filter(item => item.error);
  const ready = !!(roster.data && history.data && library.data && feed.ready);
  const members = (band?: number) => go({ page: 'roster', groupId, band });
  return <>
    <div className="pcd-columns pc-class-hub" data-ready={ready} aria-busy={!ready && !errors.length}>
      <section>
        <header><h2>班级事务</h2></header>
        <div className="pch-work">
          <button className="pcd-row" type="button" aria-label="班级作业" onClick={() => go({ page: 'papers', groupId })}>
            <NotebookPen/><b>{group.canPublish ? '作业与批阅' : '班级作业'}</b>
            {!group.canPublish && <ChevronRight/>}
          </button>
          {group.canPublish && <button className="pch-reviews" type="button" aria-label="班级批阅"
            onClick={() => go({ page: 'reviews', groupId })}>
            {summary?.groupPending ? <em>{summary.groupPending} 份待过目</em> : '查看批阅'}<ChevronRight/>
          </button>}
        </div>
        <button className="pcd-row" type="button" aria-label="课程资料"
          onClick={() => go({ page: 'materials', library: 'course', groupId })}>
          <Folder/><b>课程资料</b><small>{library.data ? library.data.total+' 份' : '—'}</small><ChevronRight/>
        </button>
        <button className="pcd-row" type="button" aria-label="课堂记录"
          onClick={() => go({ page: 'history', groupId, initialGroup: groupId })}>
          <BookOpen/><b>课堂复盘</b><small>{history.data ? history.data.total+' 讲' : '—'}</small><ChevronRight/>
        </button>
        <button className="pcd-row" type="button" aria-label="班级成员" onClick={() => members()}>
          <UsersRound/><b>班级成员</b><small>{roster.data?.total ?? group.memberCount} 人</small><ChevronRight/>
        </button>
      </section>
      <section>
        <header><h2>班级数据</h2>
          <button type="button" aria-label="班级成绩" onClick={() => go({ page: 'ledger', groupId })}>
            查看详情<ChevronRight/>
          </button>
        </header>
        <div className="pch-stats">
          <span><b>{roster.data?.average ?? '—'}</b>已发布均分</span>
          <span><b>{percent == null ? '—' : percent+'%'}</b>作业提交率</span>
        </div>
        <h3>平时分布</h3>
        {bands ? <div className="pch-bars">{bands.map((n, i) =>
          <button type="button" key={i} aria-label={ranges[i]+' 分数段，'+n+' 人'} onClick={() => members(i)}>
            {n}<i style={{ height: 66 * n / peak + '%' }}/><small>{ranges[i]}</small>
          </button>)}</div> : <p>{roster.error ? '未能获取分布' : '正在读取分布…'}</p>}
      </section>
    </div>
    {!!errors.length && <button className="pcd-retry" type="button" onClick={() => errors.forEach(item => item.reload())}>
      部分内容未加载，重新读取</button>}
  </>;
}
