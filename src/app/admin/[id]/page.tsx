"use client";

import { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { evaluationItems } from '@/config/settings';
import Link from 'next/link';

type Student = {
  id: string;
  studentId: string;
  name: string;
  title: string;
  imageUrl?: string;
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

type EvaluationDetail = Evaluation & {
  evaluatorName: string;
  evaluatorStudentId: string;
  evaluatorGroup?: string;
  evaluatorRole?: string;
};

export default function AdminDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id: targetId } = use(params);
  
  const [targetStudent, setTargetStudent] = useState<Student | null>(null);
  const [evaluationDetails, setEvaluationDetails] = useState<EvaluationDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const [resTarget, resS, resE] = await Promise.all([
          fetch(`/api/students?id=${encodeURIComponent(targetId)}`),
          fetch('/api/students'),
          fetch(`/api/evaluations?targetId=${encodeURIComponent(targetId)}`)
        ]);
        
        if (!resTarget.ok || !resS.ok || !resE.ok) throw new Error('データの取得に失敗しました');

        const found: Student = await resTarget.json();
        const students: Student[] = await resS.json();
        const evaluations: Evaluation[] = await resE.json();

        if (!found || !found.id) {
          throw new Error('指定された生徒が見つかりません');
        }
        setTargetStudent(found);

        const targetEvals = evaluations.filter(e => 
          e.targetId === targetId && (!e.presentationStatus || e.presentationStatus === 'normal')
        );

        const details: EvaluationDetail[] = targetEvals.map(ev => {
          const evaluator = students.find(s => s.id === ev.evaluatorId);
          return {
            ...ev,
            evaluatorName: evaluator ? evaluator.name : '不明なユーザー',
            evaluatorStudentId: evaluator ? evaluator.studentId : '---',
            evaluatorGroup: evaluator?.group || 'A',
            evaluatorRole: evaluator?.role || 'student'
          };
        });

        details.sort((a, b) => a.evaluatorStudentId.localeCompare(b.evaluatorStudentId));
        setEvaluationDetails(details);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [targetId]);

  if (loading) {
    return <div style={{ textAlign: 'center', marginTop: '4rem', color: 'var(--foreground)' }}>読み込み中...</div>;
  }

  if (error || !targetStudent) {
    return (
      <div style={{ textAlign: 'center', marginTop: '4rem' }}>
        <p style={{ color: 'var(--danger)' }}>{error}</p>
        <button className="btn btn-outline" onClick={() => router.push('/admin')} style={{ marginTop: '1rem', width: 'auto' }}>
          管理者画面に戻る
        </button>
      </div>
    );
  }

  // サマリー計算
  let totalDesign = 0;
  let totalInteraction = 0;
  evaluationDetails.forEach(detail => {
    totalDesign += detail.scores['design'] || 0;
    totalInteraction += detail.scores['interaction'] || 0;
  });
  const overallScore = totalDesign + totalInteraction;
  const evalCount = evaluationDetails.length;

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
        <div style={{ display: 'flex', gap: '1rem' }}>
          <Link href="/admin">
            <button className="btn btn-outline" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '99px' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
              一覧に戻る
            </button>
          </Link>
        </div>
      </header>

      <main style={{ padding: '2rem', maxWidth: '1400px', margin: '0 auto', width: '100%' }}>
        <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '1rem', display: 'flex', gap: '0.5rem' }}>
          <Link href="/admin" style={{ color: '#64748b' }}>データ管理</Link> 
          <span>&gt;</span> 
          <span style={{ color: '#0F172A', fontWeight: 600 }}>評価内訳詳細</span>
        </div>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0F172A', marginBottom: '2rem' }}>評価内訳詳細</h1>

        {/* サマリーカード */}
        <div className="glass-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
            {targetStudent.imageUrl ? (
              <img 
                src={targetStudent.imageUrl} 
                alt="作品画像" 
                style={{ width: '80px', height: '80px', borderRadius: '12px', objectFit: 'cover', border: '1px solid #E2E8F0', background: '#F8FAFC' }} 
              />
            ) : (
              <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#F1F5F9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', fontWeight: 700, color: '#0F172A' }}>
                {targetStudent.name.charAt(0)}
              </div>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginBottom: '0.5rem' }}>
                <span style={{ background: '#0F172A', color: 'white', padding: '0.2rem 0.6rem', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 700 }}>
                  {targetStudent.group || 'A'}グループ
                </span>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0F172A', margin: 0 }}>{targetStudent.name}</h2>
                <span className="badge">{targetStudent.studentId}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#94a3b8', fontSize: '0.9rem' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                {targetStudent.title}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '2rem' }}>
            <div style={{ textAlign: 'center', paddingRight: '2rem', borderRight: '1px solid #F1F5F9' }}>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, marginBottom: '0.2rem' }}>デザイン点</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0F172A' }}>{totalDesign} <span style={{ fontSize: '0.9rem', color: '#cbd5e1', fontWeight: 500 }}>合計</span></div>
            </div>
            <div style={{ textAlign: 'center', paddingRight: '2rem', borderRight: '1px solid #F1F5F9' }}>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, marginBottom: '0.2rem' }}>インタラクション点</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0F172A' }}>{totalInteraction} <span style={{ fontSize: '0.9rem', color: '#cbd5e1', fontWeight: 500 }}>合計</span></div>
            </div>
            <div style={{ textAlign: 'center', paddingRight: '2rem', borderRight: '1px solid #F1F5F9' }}>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, marginBottom: '0.2rem' }}>総合点</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0F172A' }}>{overallScore}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, marginBottom: '0.2rem' }}>評価者数</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0F172A' }}>{evalCount}<span style={{ fontSize: '1rem', fontWeight: 600 }}>名</span></div>
            </div>
          </div>
        </div>

        {/* テーブル */}
        <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ minWidth: '900px' }}>
              <thead>
                <tr>
                  <th>評価者 番号/ID</th>
                  <th>評価者 氏名 / 区分</th>
                  {evaluationItems.map(item => (
                    <th key={item.id}>
                      {item.label}<br/>
                      <span style={{ fontSize: '0.75rem', fontWeight: 'normal', color: '#cbd5e1' }}>スコア / 満点</span>
                    </th>
                  ))}
                  <th style={{ textAlign: 'right', paddingRight: '2rem' }}>合計点</th>
                </tr>
              </thead>
              <tbody>
                {evaluationDetails.map(detail => {
                  let totalScore = 0;
                  const scoresRow = evaluationItems.map(item => {
                    const score = detail.scores[item.id] || 0;
                    totalScore += score;
                    const maxScore = item.max;
                    const percentage = (score / maxScore) * 100;

                    return (
                      <td key={item.id} style={{ padding: '1.5rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                          <div style={{ width: '80px', height: '6px', background: '#F1F5F9', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ width: `${percentage}%`, height: '100%', background: '#0F172A', borderRadius: '3px' }}></div>
                          </div>
                          <div>
                            <span style={{ fontWeight: 700, color: '#0F172A' }}>{score}</span>
                            <span style={{ fontSize: '0.85rem', color: '#cbd5e1' }}> / {maxScore}</span>
                          </div>
                        </div>
                      </td>
                    );
                  });

                  const isEvaluatorOnly = detail.evaluatorRole === 'evaluator_only';

                  return (
                    <tr key={detail.id} style={{ transition: 'background 0.2s' }} onMouseEnter={e => e.currentTarget.style.background='#f8fafc'} onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <td style={{ color: '#64748b' }}>{detail.evaluatorStudentId}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 600, color: '#0F172A' }}>{detail.evaluatorName}</span>
                          {isEvaluatorOnly && (
                            <span style={{ background: '#fef3c7', color: '#92400e', fontSize: '0.7rem', padding: '0.1rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>
                              TA・教授
                            </span>
                          )}
                        </div>
                      </td>
                      {scoresRow}
                      <td style={{ fontWeight: 800, color: '#0F172A', fontSize: '1.2rem', textAlign: 'right', paddingRight: '2rem' }}>
                        {totalScore}
                      </td>
                    </tr>
                  );
                })}
                {evaluationDetails.length === 0 && (
                  <tr>
                    <td colSpan={3 + evaluationItems.length} style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
                      まだこの生徒への有効な評価がありません。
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
