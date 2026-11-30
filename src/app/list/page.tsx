"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type Student = {
  id: string;
  studentId: string;
  name: string;
  title: string;
  isLocked?: boolean;
  group?: 'A' | 'B' | 'C';
  role?: 'student' | 'evaluator_only';
};

export default function ListPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<Student | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [evaluatedIds, setEvaluatedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem('currentUser');
    if (!stored) {
      router.push('/');
      return;
    }
    const user: Student = JSON.parse(stored);
    setCurrentUser(user);

    const fetchData = async () => {
      try {
        const initialGroup = user.group || 'A';
        const [resS, resE] = await Promise.all([
          fetch(`/api/students?group=${encodeURIComponent(initialGroup)}&selfId=${encodeURIComponent(user.id)}`),
          fetch(`/api/evaluations?evaluatorId=${encodeURIComponent(user.id)}`)
        ]);
        if (!resS.ok || !resE.ok) throw new Error('データの取得に失敗しました');
        
        const studentsData: Student[] = await resS.json();
        const evalsData = await resE.json();

        // 自分自身の最新情報を取得し直す（別ブラウザ等でのロック状態の同期のため）
        const me = studentsData.find((s: Student) => s.id === user.id);
        const userGroup = me?.group || initialGroup;
        
        if (me) {
          setCurrentUser(me);
          localStorage.setItem('currentUser', JSON.stringify(me));
        }

        // フィルタリングルール:
        // 1. ログインユーザーと同じグループ (A/B/C) のみ
        // 2. 評価専任(role === 'evaluator_only')ユーザーは一覧カードに出さない（発表者のみ表示）
        const groupTargetStudents = studentsData.filter((s: Student) => {
          const studentGroup = s.group || 'A';
          const isPresenter = s.role !== 'evaluator_only';
          return studentGroup === userGroup && isPresenter;
        });

        const sortedData = groupTargetStudents.sort((a: Student, b: Student) => (a.studentId || '').localeCompare(b.studentId || '', undefined, { numeric: true }));
        setStudents(sortedData);

        const myEvals = evalsData.filter((e: any) => e.evaluatorId === user.id);
        setEvaluatedIds(new Set(myEvals.map((e: any) => e.targetId)));

      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [router]);


  const handleLock = async () => {
    if (!confirm('評価を確定しますか？確定後はすべての評価が変更できなくなります。')) return;
    try {
      const res = await fetch('/api/students', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: currentUser?.id, isLocked: true })
      });
      if (!res.ok) throw new Error('確定に失敗しました');
      const updatedUser = await res.json();
      setCurrentUser(updatedUser);
      localStorage.setItem('currentUser', JSON.stringify(updatedUser));
      alert('評価を確定しました！お疲れ様でした。');
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (loading || !currentUser) {
    return <div style={{ textAlign: 'center', marginTop: '4rem', color: 'var(--foreground)' }}>読み込み中...</div>;
  }

  const userGroup = currentUser.group || 'A';
  const isEvaluatorOnly = currentUser.role === 'evaluator_only';
  const evaluatableStudents = students.filter(s => s.id !== currentUser.id);
  const evaluatedCount = evaluatableStudents.filter(s => evaluatedIds.has(s.id)).length;
  const totalCount = evaluatableStudents.length;
  const unevaluatedCount = Math.max(0, totalCount - evaluatedCount);
  const isAllEvaluated = evaluatedCount === totalCount && totalCount > 0;
  const isLocked = currentUser.isLocked;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', boxSizing: 'border-box', minHeight: '100vh', background: 'var(--background)' }}>
      {/* ヘッダー */}
      <header className="app-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{ background: '#0F172A', color: 'white', padding: '6px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
            </svg>
          </div>
          <span style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0F172A' }}>PeerReview</span>
        </div>
        <div className="app-header-right" style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: 'var(--text-muted)', fontSize: '0.9rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ background: '#0F172A', color: '#FFFFFF', padding: '0.2rem 0.6rem', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 700 }}>
              {userGroup}グループ {isEvaluatorOnly && '(TA・教授)'}
            </span>
            <span style={{ fontWeight: 600, color: 'var(--foreground)' }}>{currentUser.name}</span>
          </div>
        </div>
      </header>

      <main style={{ padding: '1.5rem 1rem', maxWidth: '1200px', margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: 'clamp(1.4rem, 4vw, 1.8rem)', fontWeight: 700, color: '#0F172A', marginBottom: '0.5rem' }}>
              【{userGroup}グループ】発表者一覧
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {isEvaluatorOnly ? '発表者を選択して評価・採点を行ってください（評価専任）' : '発表者を選択して評価を入力してください'}
            </p>
          </div>
          <div>
            {isLocked ? (
              <div style={{ background: '#dcfce7', color: '#166534', padding: '0.6rem 1.2rem', borderRadius: '8px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                評価は確定済みです
              </div>
            ) : isAllEvaluated ? (
              <button className="btn" onClick={handleLock} style={{ background: '#10b981', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.95rem', padding: '0.75rem 1.25rem', width: '100%', justifyContent: 'center' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                全員の評価を確定する
              </button>
            ) : null}
          </div>
        </div>

        {/* ステータスバッジ */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
          <div style={{ background: '#FFFFFF', padding: '0.4rem 0.8rem', borderRadius: '99px', border: '1px solid var(--card-border)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e' }}></span>
            評価済み {evaluatedCount}
          </div>
          <div style={{ background: '#FFFFFF', padding: '0.4rem 0.8rem', borderRadius: '99px', border: '1px solid var(--card-border)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#eab308' }}></span>
            未評価 {unevaluatedCount}
          </div>
          <div style={{ background: '#FFFFFF', padding: '0.4rem 0.8rem', borderRadius: '99px', border: '1px solid var(--card-border)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#94a3b8' }}></span>
            {userGroup}グループ対象 {totalCount} 名
          </div>
        </div>

        {error && <div style={{ color: 'var(--danger)', marginBottom: '1rem' }}>{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '1.25rem' }}>
          {students.map((student, index) => {
            const isSelf = student.id === currentUser.id;
            const isEvaluated = evaluatedIds.has(student.id);
            const cardBg = isSelf ? '#0F172A' : '#FFFFFF';
            const textColor = isSelf ? '#FFFFFF' : '#0F172A';
            const mutedColor = isSelf ? '#94A3B8' : '#64748b';
            
            return (
              <Link href={`/evaluate/${student.id}`} key={student.id}>
                <div style={{ 
                  background: cardBg, 
                  border: `1px solid ${isSelf ? '#0F172A' : 'var(--card-border)'}`, 
                  borderRadius: '16px', 
                  padding: '1.5rem', 
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03)',
                  transition: 'transform 0.2s',
                  cursor: 'pointer',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  opacity: isLocked ? 0.7 : 1
                }}
                onMouseEnter={e => e.currentTarget.style.transform = isLocked ? 'none' : 'translateY(-2px)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                    <div style={{ background: isSelf ? 'rgba(255,255,255,0.1)' : '#F1F5F9', color: isSelf ? '#cbd5e1' : '#64748b', padding: '0.2rem 0.6rem', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600 }}>
                      {student.studentId}
                    </div>
                    <div>
                      {isSelf ? (
                        <span style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', padding: '0.2rem 0.6rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>自分</span>
                      ) : isEvaluated ? (
                        <span className="badge badge-success">● 評価済み</span>
                      ) : (
                        <span className="badge badge-warning">● 未評価</span>
                      )}
                    </div>
                  </div>
                  
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: textColor, marginBottom: '0.5rem' }}>{student.name}</div>
                  
                  <div style={{ fontSize: '0.9rem', color: mutedColor, display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '1.5rem', flex: 1 }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                    {student.title}
                  </div>
                  
                  <div 
                    style={{
                      marginTop: 'auto',
                      padding: '0.65rem 1rem',
                      borderRadius: '10px',
                      fontSize: '0.9rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.5rem',
                      transition: 'all 0.2s ease',
                      background: isSelf
                        ? '#FFFFFF'
                        : isEvaluated
                        ? '#F1F5F9'
                        : '#0F172A',
                      color: isSelf
                        ? '#0F172A'
                        : isEvaluated
                        ? '#334155'
                        : '#FFFFFF',
                      border: isEvaluated && !isSelf ? '1px solid #E2E8F0' : 'none',
                      boxShadow: isSelf
                        ? '0 2px 6px rgba(0, 0, 0, 0.15)'
                        : isEvaluated
                        ? 'none'
                        : '0 3px 8px rgba(15, 23, 42, 0.18)'
                    }}
                  >
                    <span>
                      {isLocked 
                        ? '内容を確認' 
                        : isSelf 
                        ? '編集する' 
                        : (isEvaluated ? '評価を確認' : '評価する')}
                    </span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                  </div>
                </div>
              </Link>
            );
          })}
          {students.length === 0 && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>
              【{userGroup}グループ】にはまだ発表者が登録されていません。
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
