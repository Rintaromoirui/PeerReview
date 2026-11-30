"use client";

import { useEffect, useState } from 'react';
import { evaluationItems } from '@/config/settings';
import Link from 'next/link';

type Student = {
  id: string;
  studentId: string;
  name: string;
  title: string;
  group?: 'A' | 'B' | 'C';
  role?: 'student' | 'evaluator_only';
};

type Evaluation = {
  id: string;
  evaluatorId: string;
  targetId: string;
  scores: Record<string, number>;
  presentationStatus?: 'normal' | 'self' | 'absent';
};

export default function AdminPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<'all' | 'A' | 'B' | 'C'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchData = async () => {
    setRefreshing(true);
    setError('');
    try {
      const [resS, resE] = await Promise.all([
        fetch('/api/students'),
        fetch('/api/evaluations')
      ]);
      if (!resS.ok || !resE.ok) {
        throw new Error('データベースからの取得に失敗しました（プラン通信上限または接続エラー）');
      }
      const dataS = await resS.json();
      const dataE = await resE.json();
      const sortedStudents = (Array.isArray(dataS) ? dataS : []).sort((a: Student, b: Student) =>
        (a.studentId || '').localeCompare(b.studentId || '', undefined, { numeric: true })
      );
      setStudents(sortedStudents);
      setEvaluations(Array.isArray(dataE) ? dataE : []);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'データの取得に失敗しました');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm('この生徒を削除しますか？関連する評価もすべて消去されます。')) return;
    try {
      await fetch(`/api/students?id=${id}`, { method: 'DELETE' });
      fetchData();
    } catch(err) {
      alert('削除に失敗しました');
    }
  };

  const handleResetAll = async () => {
    if (!confirm('【警告】本当にすべての生徒データと評価データを削除しますか？この操作は取り消せません。')) return;
    if (!confirm('【最終確認】全データをリセットします。よろしいですか？')) return;
    
    try {
      await fetch('/api/students?all=true', { method: 'DELETE' });
      fetchData();
      alert('すべてのデータを削除しました。');
    } catch(err) {
      alert('リセットに失敗しました');
    }
  };

  const handleExportCSV = () => {
    let csvContent = 'グループ,学籍番号,氏名,作品タイトル,';
    evaluationItems.forEach(item => {
      csvContent += `${item.label}(合計),${item.label}(平均),`;
    });
    csvContent += '総合計(全項目),総合平均(全項目)\n';

    const filteredForCSV = students.filter(s => s.role !== 'evaluator_only' && (selectedGroup === 'all' || (s.group || 'A') === selectedGroup));

    filteredForCSV.forEach(student => {
      const studentEvals = evaluations.filter(e => e.targetId === student.id && (!e.presentationStatus || e.presentationStatus === 'normal'));
      const evalCount = studentEvals.length;
      
      let row = `${student.group || 'A'},${student.studentId},${student.name},${student.title},`;
      
      let overallTotal = 0;
      
      evaluationItems.forEach(item => {
        const itemSum = studentEvals.reduce((acc, curr) => acc + (curr.scores[item.id] || 0), 0);
        const itemAvg = evalCount > 0 ? (itemSum / evalCount).toFixed(2) : '0.00';
        overallTotal += itemSum;
        row += `${itemSum},${itemAvg},`;
      });
      
      const overallAvg = evalCount > 0 ? (overallTotal / evalCount).toFixed(2) : '0.00';
      row += `${overallTotal},${overallAvg}\n`;
      csvContent += row;
    });

    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `評価集計結果_${selectedGroup}グループ.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading && students.length === 0) {
    return <div style={{ textAlign: 'center', marginTop: '4rem', color: 'var(--foreground)' }}>読み込み中...</div>;
  }

  // 発表者生徒（評価専任を除く）
  const presenterStudents = students.filter(s => s.role !== 'evaluator_only');

  // 表示グループのフィルタリング
  const displayedStudents = presenterStudents.filter(s => {
    if (selectedGroup === 'all') return true;
    return (s.group || 'A') === selectedGroup;
  });

  // KPI計算
  const validEvals = evaluations.filter(e => (!e.presentationStatus || e.presentationStatus === 'normal'));
  const totalPresenterCount = displayedStudents.length;
  
  // 表示中発表者に対する評価
  const displayedStudentIds = new Set(displayedStudents.map(s => s.id));
  const displayedEvals = validEvals.filter(e => displayedStudentIds.has(e.targetId));
  const totalEvalsCount = displayedEvals.length;
  
  let designTotal = 0;
  let interactionTotal = 0;
  displayedEvals.forEach(e => {
    designTotal += e.scores['design'] || 0;
    interactionTotal += e.scores['interaction'] || 0;
  });
  
  const avgDesign = totalEvalsCount > 0 ? (designTotal / totalEvalsCount).toFixed(1) : '0.0';
  const avgInteraction = totalEvalsCount > 0 ? (interactionTotal / totalEvalsCount).toFixed(1) : '0.0';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', boxSizing: 'border-box', minHeight: '100vh', background: 'var(--background)' }}>
      {/* ヘッダー */}
      <header className="app-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
          <div style={{ background: '#0F172A', color: 'white', padding: '6px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
            </svg>
          </div>
          <div>
            <h1 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0F172A', lineHeight: '1.2' }}>管理者用データ管理</h1>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>PeerReview Admin</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
          <button
            className="btn btn-outline"
            onClick={fetchData}
            disabled={refreshing}
            style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '99px' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
            {refreshing ? '更新中...' : '更新'}
          </button>
          <button className="btn btn-outline" onClick={handleExportCSV} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '99px' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            CSVをダウンロード
          </button>
          <button className="btn btn-danger-outline" onClick={handleResetAll} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '99px' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
            全データリセット
          </button>
        </div>
      </header>

      <main style={{ padding: '2rem', maxWidth: '1400px', margin: '0 auto', width: '100%' }}>
        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#dc2626', padding: '1rem', borderRadius: '12px', marginBottom: '1.5rem', fontWeight: 600 }}>
            {error}
          </div>
        )}
        
        {/* グループ切替タブ */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', background: '#FFFFFF', padding: '4px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
            {[
              { id: 'all', label: 'すべて表示' },
              { id: 'A', label: 'Aグループ' },
              { id: 'B', label: 'Bグループ' },
              { id: 'C', label: 'Cグループ' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedGroup(tab.id as any)}
                style={{
                  padding: '0.5rem 1.2rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: selectedGroup === tab.id ? '#0F172A' : 'transparent',
                  color: selectedGroup === tab.id ? '#FFFFFF' : '#64748b',
                  fontWeight: selectedGroup === tab.id ? 700 : 500,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* KPIカード */}
        <div className="kpi-grid">
          <div className="kpi-card">
            <div>
              <div className="kpi-title">登録発表者数 ({selectedGroup === 'all' ? '全体' : `${selectedGroup}グループ`})</div>
              <div className="kpi-value">{totalPresenterCount}</div>
            </div>
            <div className="kpi-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            </div>
          </div>
          <div className="kpi-card">
            <div>
              <div className="kpi-title">総評価数</div>
              <div className="kpi-value">{totalEvalsCount}</div>
            </div>
            <div className="kpi-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
            </div>
          </div>
          <div className="kpi-card">
            <div>
              <div className="kpi-title">デザイン点平均</div>
              <div className="kpi-value">{avgDesign}</div>
            </div>
            <div className="kpi-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z"></path><path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"></path><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>
            </div>
          </div>
          <div className="kpi-card">
            <div>
              <div className="kpi-title">インタラクション点平均</div>
              <div className="kpi-value">{avgInteraction}</div>
            </div>
            <div className="kpi-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
            </div>
          </div>
        </div>

        {/* データテーブル */}
        <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ minWidth: '900px' }}>
              <thead>
                <tr>
                  <th>グループ</th>
                  <th>学籍番号</th>
                  <th>氏名 / 作品</th>
                  <th>評価数</th>
                  {evaluationItems.map(item => (
                    <th key={item.id}>{item.label}<br/><span style={{fontSize:'0.75rem', fontWeight:'normal', color:'#94a3b8'}}>合計 / 平均</span></th>
                  ))}
                  <th>総合</th>
                  <th style={{ textAlign: 'center' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {displayedStudents.map(student => {
                  const studentEvals = evaluations.filter(e => e.targetId === student.id && (!e.presentationStatus || e.presentationStatus === 'normal'));
                  const evalCount = studentEvals.length;
                  let overallTotal = 0;
                  
                  const itemScores = evaluationItems.map(item => {
                    const sum = studentEvals.reduce((acc, curr) => acc + (curr.scores[item.id] || 0), 0);
                    overallTotal += sum;
                    const avg = evalCount > 0 ? (sum / evalCount).toFixed(1) : '0.0';
                    return { id: item.id, sum, avg };
                  });

                  return (
                    <tr key={student.id} style={{ transition: 'background 0.2s' }} onMouseEnter={e => e.currentTarget.style.background='#f8fafc'} onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <td>
                        <span style={{ background: '#0F172A', color: 'white', padding: '0.2rem 0.6rem', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 700 }}>
                          {student.group || 'A'}
                        </span>
                      </td>
                      <td style={{ color: '#64748b' }}>{student.studentId}</td>
                      <td>
                        <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: '0.2rem' }}>{student.name}</div>
                        <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>{student.title}</div>
                      </td>
                      <td style={{ fontWeight: 600 }}>{evalCount}</td>
                      {itemScores.map(score => (
                        <td key={score.id}>
                          <span style={{ fontWeight: 700, color: '#0F172A' }}>{score.sum}</span>
                          <span style={{ color: '#94a3b8', fontSize: '0.85rem', marginLeft:'0.3rem' }}>/ {score.avg}</span>
                        </td>
                      ))}
                      <td style={{ fontWeight: 800, color: '#0F172A', fontSize: '1.1rem' }}>{overallTotal}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                          <Link href={`/admin/${student.id}`}>
                            <button className="btn btn-outline" style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem', borderRadius: '6px' }}>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                              詳細
                            </button>
                          </Link>
                          <button 
                            className="btn btn-danger-outline" 
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem', borderRadius: '6px' }}
                            onClick={() => handleDelete(student.id)}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                            削除
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {displayedStudents.length === 0 && (
                  <tr>
                    <td colSpan={6 + evaluationItems.length} style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
                      該当する生徒データがありません。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
