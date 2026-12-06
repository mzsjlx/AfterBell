import React, { useMemo, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

interface GradeRecord {
  id: string;
  name: string;
  studentNo: string;
  usual: number;
  lab: number;
  finalExam: number | null;
}

const INITIAL_GRADE_RECORDS: GradeRecord[] = [
  { id: 'g-1', name: '林清晏', studentNo: '20240103', usual: 90, lab: 80, finalExam: 85 },
  { id: 'g-2', name: '沈知行', studentNo: '20240108', usual: 80, lab: 80, finalExam: 90 },
  { id: 'g-3', name: '许嘉宁', studentNo: '20240112', usual: 90, lab: 90, finalExam: 90 },
  { id: 'g-4', name: '陈安', studentNo: '20240116', usual: 80, lab: 90, finalExam: null },
  { id: 'g-5', name: '宋予宁', studentNo: '20240118', usual: 80, lab: 80, finalExam: 70 },
  { id: 'g-6', name: '顾言', studentNo: '20240121', usual: 80, lab: 80, finalExam: 85 },
  // Page 2+ realistic class roster (42 total)
  { id: 'g-7', name: '周子谦', studentNo: '20240124', usual: 85, lab: 82, finalExam: 81 },
  { id: 'g-8', name: '陆明远', studentNo: '20240125', usual: 88, lab: 86, finalExam: 88 },
  { id: 'g-9', name: '唐婉清', studentNo: '20240128', usual: 92, lab: 90, finalExam: 93 },
  { id: 'g-10', name: '程景铄', studentNo: '20240131', usual: 78, lab: 80, finalExam: 75 },
  { id: 'g-11', name: '苏禾', studentNo: '20240134', usual: 86, lab: 88, finalExam: 84 },
  { id: 'g-12', name: '江亦辰', studentNo: '20240136', usual: 82, lab: 84, finalExam: 79 },
];

function calcTotal(r: GradeRecord): number | null {
  if (r.finalExam === null) return null;
  return Math.round(r.usual * 0.3 + r.lab * 0.3 + r.finalExam * 0.4);
}

function calcRating(total: number | null): string {
  if (total === null) return '待评价';
  if (total >= 90) return '优秀';
  if (total >= 80) return '良好';
  if (total >= 70) return '中等';
  return '需关注';
}

export const ClassGradesTab: React.FC = () => {
  const [records, setRecords] = useState<GradeRecord[]>(INITIAL_GRADE_RECORDS);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'pending'>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [editingRecord, setEditingRecord] = useState<GradeRecord | null>(null);
  const [editFinalInput, setEditFinalInput] = useState('84');
  const [toast, setToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const pendingCount = useMemo(() => records.filter((r) => r.finalExam === null).length, [records]);
  const completedCount = 42 - pendingCount;

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (statusFilter === 'pending' && r.finalExam !== null) return false;
      if (statusFilter === 'done' && r.finalExam === null) return false;
      if (search.trim()) {
        const q = search.trim();
        if (!r.name.includes(q) && !r.studentNo.includes(q)) return false;
      }
      return true;
    });
  }, [records, search, statusFilter]);

  const pageSize = 6;
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleSaveScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    const score = Math.min(100, Math.max(0, Number(editFinalInput) || 0));
    setRecords((prev) => prev.map((r) => (r.id === editingRecord.id ? { ...r, finalExam: score } : r)));
    triggerToast(`已保存 ${editingRecord.name} 期末成绩：${score} 分`);
    setEditingRecord(null);
  };

  const handleExportCsv = () => {
    const header = '学号,姓名,平时成绩(30%),实验成绩(30%),期末考试(40%),总评,综合评价\n';
    const body = records
      .map((r) => {
        const t = calcTotal(r);
        return `${r.studentNo},${r.name},${r.usual},${r.lab},${r.finalExam ?? '待录入'},${t ?? '—'},${calcRating(t)}`;
      })
      .join('\n');
    const blob = new Blob(['\ufeff' + header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '电气2401班-电路原理成绩册.csv';
    a.click();
    URL.revokeObjectURL(url);
    triggerToast('已导出《电气2401班-电路原理成绩册.csv》');
  };

  return (
    <div className="px-8 xl:px-10 pt-7 pb-6 flex flex-col min-h-full relative">
      {toast && (
        <div className="fixed top-5 right-8 z-50 px-4 py-2 rounded-full bg-[#1C1F36]/92 text-white text-[13px] shadow-lg view-enter pointer-events-none">
          {toast}
        </div>
      )}

      {/* Top Title + Primary Action Row */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h1 className="teacher-editorial-serif text-[36px] xl:text-[40px] font-bold text-[#181B32] leading-none tracking-[0.02em]">
            成绩管理
          </h1>
          <span aria-hidden="true" className="w-px h-[24px] bg-[#D5D3DF] self-center" />
          <span className="text-[19px] font-normal text-[#565970]">成绩册草稿</span>
        </div>

        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => {
              const firstPending = records.find((r) => r.finalExam === null) || records[0];
              setEditingRecord(firstPending);
              setEditFinalInput(String(firstPending.finalExam ?? 84));
            }}
            className="h-[40px] px-6 rounded-[10px] bg-[#6659E6] hover:bg-[#574AD8] text-white text-[15px] font-medium shadow-[0_6px_16px_-6px_rgba(92,80,224,0.48)] cursor-pointer transition-colors"
          >
            录入成绩
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="text-[15.5px] font-medium text-[#22253A] hover:text-[#5B4EE0] cursor-pointer transition-colors"
          >
            导出成绩册
          </button>
        </div>
      </div>

      {/* Summary Line */}
      <div className="mt-3.5 text-[15px] text-[#3F4258] tabular-nums">
        <span>全班 42 人</span>
        <span className="ml-5">已形成总评 {completedCount} 人</span>
        <span className="mx-2 text-[#9A9CAE]">·</span>
        <span>{pendingCount} 人待补录</span>
      </div>

      {/* Minimalist Underline Search + Status Filter */}
      <div className="mt-5 flex items-center justify-between gap-6">
        <div className="w-full max-w-[460px] pb-2 border-b border-[#D6D4E0] flex items-center gap-2.5">
          <Search size={17} strokeWidth={1.65} className="text-[#6F7287] shrink-0" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="搜索姓名或学号"
            className="w-full bg-transparent text-[15px] text-[#1A1D32] placeholder:text-[#8E90A2] outline-none"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="text-[#8E90A2] cursor-pointer">
              <X size={14} />
            </button>
          )}
        </div>

        <div className="relative flex items-center gap-2 text-[15px] shrink-0">
          <span className="text-[#4F5268]">录入状态：</span>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className="min-w-[78px] pb-1.5 border-b border-[#D6D4E0] flex items-center justify-between gap-2 text-[#1D2035] font-medium cursor-pointer"
          >
            <span>{statusFilter === 'all' ? '全部' : statusFilter === 'pending' ? '待补录' : '已完成'}</span>
            <ChevronDown size={15} className="text-[#6E7186]" />
          </button>
          {filterOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-[124px] surface-elevated p-1.5 z-40 space-y-0.5 text-[13.5px]">
              {(
                [
                  { k: 'all', label: '全部' },
                  { k: 'pending', label: '待补录' },
                  { k: 'done', label: '已完成' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.k);
                    setFilterOpen(false);
                    setPage(1);
                  }}
                  className={`w-full px-3 py-1.5 rounded-[8px] text-left cursor-pointer ${
                    statusFilter === opt.k ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold' : 'hover:bg-[#F5F4FA]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Clean Editorial Grade Table */}
      <div className="mt-6 flex-1">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[#ECEAEF] text-[14.5px] font-semibold text-[#1C1F34]">
              <th className="pb-3.5 text-left font-semibold w-[18%]">学生</th>
              <th className="pb-3.5 text-center font-semibold w-[15%]">平时成绩 30%</th>
              <th className="pb-3.5 text-center font-semibold w-[15%]">实验成绩 30%</th>
              <th className="pb-3.5 text-center font-semibold w-[16%]">期末考试 40%</th>
              <th className="pb-3.5 text-center font-semibold w-[11%]">总评</th>
              <th className="pb-3.5 text-center font-semibold w-[12%]">综合评价</th>
              <th className="pb-3.5 text-right font-semibold w-[13%] pr-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => {
              const total = calcTotal(row);
              const rating = calcRating(total);
              const isMissing = row.finalExam === null;
              return (
                <tr
                  key={row.id}
                  className="border-b border-[#F1EFF6] hover:bg-white/60 transition-colors text-[15.5px] text-[#262940]"
                >
                  <td className="py-3">
                    <div className="font-semibold text-[#181B32] leading-snug">{row.name}</div>
                    <div className="text-[13px] text-[#7D8094] tabular-nums mt-0.5">{row.studentNo}</div>
                  </td>
                  <td className="py-3 text-center tabular-nums">{row.usual}</td>
                  <td className="py-3 text-center tabular-nums">{row.lab}</td>
                  <td className="py-3 text-center tabular-nums">
                    {isMissing ? (
                      <span className="inline-flex items-center gap-1.5 text-[#3A3D52]">
                        <span className="w-[7px] h-[7px] rounded-full bg-[#EEA054]" />
                        <span>待录入</span>
                      </span>
                    ) : (
                      row.finalExam
                    )}
                  </td>
                  <td className="py-3 text-center font-bold text-[#181B32] tabular-nums">{total ?? '—'}</td>
                  <td className="py-3 text-center text-[#3A3D52]">{rating}</td>
                  <td className="py-3 text-right pr-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRecord(row);
                        setEditFinalInput(String(row.finalExam ?? 84));
                      }}
                      className="text-[15px] font-medium text-[#524AD6] hover:text-[#3A33B6] cursor-pointer transition-colors"
                    >
                      {isMissing ? '补录成绩' : '查看详情'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Pagination */}
      <div className="mt-5 pt-2 flex items-center justify-between text-[14.5px] text-[#55586E] tabular-nums">
        <span>
          第 {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, Math.max(page * pageSize, 6))} 位，共 42 人
        </span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="text-[#8E90A4] disabled:opacity-50 hover:text-[#262940] cursor-pointer"
          >
            上一页
          </button>
          {[1, 2, 3].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p <= 2 ? p : 1)}
              className={`px-1 pb-0.5 cursor-pointer transition-colors ${
                page === p
                  ? 'text-[#181B32] font-semibold border-b-2 border-[#6659E6]'
                  : 'text-[#3A3D52] hover:text-[#5B4EE0]'
              }`}
            >
              {p}
            </button>
          ))}
          <span className="text-[#8E90A4]">…</span>
          <button type="button" onClick={() => setPage(2)} className="text-[#3A3D52] hover:text-[#5B4EE0] cursor-pointer">
            7
          </button>
          <button
            type="button"
            onClick={() => setPage((p) => (p < 2 ? p + 1 : 1))}
            className="text-[#524AD6] font-medium hover:text-[#3A33B6] cursor-pointer"
          >
            下一页
          </button>
        </div>
      </div>

      {/* Interactive Grade Entry / Detail Modal */}
      {editingRecord && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setEditingRecord(null)}
        >
          <form
            onSubmit={handleSaveScore}
            className="surface-elevated view-enter w-full max-w-[420px] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <div>
                <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">
                  {editingRecord.finalExam === null ? '补录期末成绩' : '学生成绩详情'} · {editingRecord.name}
                </h3>
                <p className="text-[12.5px] text-[#7D8094] mt-0.5">学号：{editingRecord.studentNo} · 电气2401班</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[13.5px]">
              <div className="p-3 rounded-[10px] bg-[#F6F5FB]">
                <div className="text-[12px] text-[#7D8094]">平时成绩（30%）</div>
                <div className="text-[20px] font-semibold text-[#181B32] mt-0.5 tabular-nums">{editingRecord.usual}</div>
              </div>
              <div className="p-3 rounded-[10px] bg-[#F6F5FB]">
                <div className="text-[12px] text-[#7D8094]">实验成绩（30%）</div>
                <div className="text-[20px] font-semibold text-[#181B32] mt-0.5 tabular-nums">{editingRecord.lab}</div>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#4F5268]">期末考试成绩（40%，0–100）</label>
              <input
                type="number"
                min={0}
                max={100}
                value={editFinalInput}
                onChange={(e) => setEditFinalInput(e.target.value)}
                className="w-full h-10 px-3.5 rounded-[10px] border border-[#E2E0EC] bg-white text-[15px] text-[#181B32] outline-none focus:border-[#6659E6] tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="h-9 px-4 rounded-full border border-[#E4E2EC] text-[13px] text-[#4E5166] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-full bg-[#6659E6] hover:bg-[#574AD8] text-white text-[13px] font-medium cursor-pointer"
              >
                保存成绩
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
