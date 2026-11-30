"use client";

import { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { evaluationItems } from '@/config/settings';
import Link from 'next/link';
import { compressImageFile } from '@/lib/imageUtils';

type Student = {
  id: string;
  studentId: string;
  name: string;
  title: string;
  imageUrl?: string;
  isLocked?: boolean;
  group?: 'A' | 'B' | 'C';
  role?: 'student' | 'evaluator_only' | string;
};

export default function EvaluatePage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id: targetId } = use(params);
  const [currentUser, setCurrentUser] = useState<Student | null>(null);
  const [targetStudent, setTargetStudent] = useState<Student | null>(null);
  const [isEvaluated, setIsEvaluated] = useState(false);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  
  const initialScores: Record<string, number> = {};
  evaluationItems.forEach(item => {
    initialScores[item.id] = Math.ceil(item.max / 2) || 0;
  });
  
  const [scores, setScores] = useState<Record<string, number>>(initialScores);
  const [presentationStatus, setPresentationStatus] = useState<'normal' | 'absent'>('normal');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 自分の情報編集用State
  const [editStudentId, setEditStudentId] = useState('');
  const [editName, setEditName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editSuccess, setEditSuccess] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem('currentUser');
    if (!stored) {
      router.push('/');
      return;
    }
    const user = JSON.parse(stored);
    setCurrentUser(user);

    const fetchTargetAndEval = async () => {
      try {
        const isSelfTarget = targetId === user.id;
        const [resTarget, resE, resMe] = await Promise.all([
          fetch(`/api/students?id=${encodeURIComponent(targetId)}`),
          isSelfTarget
            ? Promise.resolve(null)
            : fetch(`/api/evaluations?evaluatorId=${encodeURIComponent(user.id)}&targetId=${encodeURIComponent(targetId)}`),
          isSelfTarget
            ? Promise.resolve(null)
            : fetch(`/api/students?id=${encodeURIComponent(user.id)}&light=true`),
        ]);
        if (!resTarget.ok || (resE && !resE.ok)) throw new Error('データの取得に失敗しました');
        
        const found: Student = await resTarget.json();
        if (!found || !found.id) throw new Error('対象が見つかりません');
        
        setTargetStudent(found);

        // 自分の最新情報を同期（isLocked等）
        if (isSelfTarget) {
          const { imageUrl: _, ...lightMe } = found;
          setCurrentUser(lightMe);
          localStorage.setItem('currentUser', JSON.stringify(lightMe));
          setEditStudentId(found.studentId || '');
          setEditName(found.name || '');
          setEditTitle(found.title || '');
          setEditImageUrl(found.imageUrl || '');
        } else if (resMe && resMe.ok) {
          const me: Student = await resMe.json();
          if (me && me.id) {
            setCurrentUser(me);
            localStorage.setItem('currentUser', JSON.stringify(me));
          }
        }

        if (resE) {
          const evalsData = await resE.json();
          const myEval = evalsData.find((e: any) => e.evaluatorId === user.id && e.targetId === targetId);
          if (myEval) {
            setIsEvaluated(true);
            if (myEval.scores) setScores(myEval.scores);
            if (myEval.presentationStatus) setPresentationStatus(myEval.presentationStatus);
          }
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchTargetAndEval();
  }, [targetId, router]);

  const isLocked = !!currentUser?.isLocked;
  const isSelf = !!(currentUser && targetStudent && currentUser.id === targetStudent.id);

  const handleScoreChange = (itemId: string, value: number) => {
    if (isLocked) return;
    setScores(prev => ({ ...prev, [itemId]: value }));
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const dataUrl = await compressImageFile(file);
      setEditImageUrl(dataUrl);
    } catch {
      setError('画像の読み込みに失敗しました');
    }
  };

  // 他者評価保存処理
  const handleSubmitEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !targetStudent || isLocked) return;
    
    setSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evaluatorId: currentUser.id,
          targetId: targetStudent.id,
          scores,
          presentationStatus
        })
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || '評価の保存に失敗しました');
      }

      router.push('/list');
    } catch (err: any) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  // 自分の情報更新処理
  const handleUpdateSelfInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    if (!editStudentId || !editName) {
      setError('学籍番号と氏名を入力してください');
      return;
    }

    if (currentUser.role !== 'evaluator_only' && !editTitle) {
      setError('作品タイトルを入力してください');
      return;
    }

    setSubmitting(true);
    setError('');
    setEditSuccess('');

    try {
      const res = await fetch('/api/students', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentUser.id,
          studentId: editStudentId,
          name: editName,
          title: editTitle,
          imageUrl: editImageUrl
        })
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || '情報の更新に失敗しました');
      }

      const updatedUser = await res.json();
      setCurrentUser(updatedUser);
      setTargetStudent(updatedUser);
      localStorage.setItem('currentUser', JSON.stringify(updatedUser));
      setEditSuccess('登録情報を更新しました！');
      
      setTimeout(() => {
        router.push('/list');
      }, 800);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !currentUser) {
    return <div style={{ textAlign: 'center', marginTop: '4rem', color: 'var(--foreground)' }}>読み込み中...</div>;
  }

  if (error && !targetStudent) {
    return (
      <div style={{ textAlign: 'center', marginTop: '4rem' }}>
        <p style={{ color: 'var(--danger)' }}>{error}</p>
        <button className="btn btn-outline" onClick={() => router.push('/list')} style={{ marginTop: '1rem', width: 'auto' }}>
          一覧に戻る
        </button>
      </div>
    );
  }

  if (!targetStudent) {
    return <div style={{ textAlign: 'center', marginTop: '4rem', color: 'var(--foreground)' }}>データが見つかりません</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', boxSizing: 'border-box', minHeight: '100vh', background: 'var(--background)' }}>
      <div style={{ width: '100%', maxWidth: '900px', padding: '1.5rem 0.8rem' }}>
        
        {/* パンくずとカード */}
        <div className="glass-panel" style={{ marginBottom: '1.5rem', border: 'none' }}>
          <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '0.8rem', display: 'flex', gap: '0.5rem' }}>
            <Link href="/list" style={{ color: '#64748b' }}>発表者一覧</Link> 
            <span>&gt;</span> 
            <span style={{ color: '#0F172A', fontWeight: 600 }}>{isSelf ? '自分の情報の編集' : '評価入力'}</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.8rem' }}>
            <div>
              <h1 style={{ fontSize: 'clamp(1.4rem, 4.5vw, 1.8rem)', fontWeight: 800, color: '#0F172A', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                {targetStudent.name}
                {isSelf && (
                  <span style={{ fontSize: '0.75rem', background: 'var(--primary)', color: 'white', padding: '0.2rem 0.6rem', borderRadius: '4px' }}>自分</span>
                )}
              </h1>
              <div style={{ display: 'flex', gap: '1rem', color: '#64748b', fontSize: '0.85rem', flexWrap: 'wrap' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ color: '#cbd5e1' }}>#</span> {targetStudent.studentId}
                </span>
                {targetStudent.title && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                    {targetStudent.title}
                  </span>
                )}
              </div>
            </div>
            <div>
              {!isSelf && (
                isEvaluated ? (
                  <span className="badge badge-success" style={{ padding: '0.35rem 0.8rem' }}>● 評価済み</span>
                ) : (
                  <span className="badge badge-warning" style={{ padding: '0.35rem 0.8rem' }}>● 未評価</span>
                )
              )}
            </div>
          </div>
        </div>

        {isLocked && !isSelf && (
          <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#dc2626', padding: '0.8rem 1rem', borderRadius: '12px', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
            この評価はすでに確定済みのため、変更することはできません。
          </div>
        )}

        {error && <div style={{ color: 'var(--danger)', marginBottom: '1rem', fontWeight: 600 }}>{error}</div>}

        {/* 自分の場合：登録情報編集フォーム */}
        {isSelf ? (
          <form onSubmit={handleUpdateSelfInfo} className="glass-panel" style={{ border: 'none' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0F172A', marginBottom: '1.5rem' }}>
              登録情報の変更
            </h2>

            {editSuccess && (
              <div style={{ background: '#dcfce7', color: '#166534', padding: '0.8rem 1rem', borderRadius: '8px', marginBottom: '1.5rem', fontWeight: 600, fontSize: '0.9rem' }}>
                {editSuccess}
              </div>
            )}

            <div className="input-group" style={{ marginBottom: '1.25rem' }}>
              <label className="input-label" htmlFor="editStudentId" style={{ fontSize: '0.9rem' }}>学籍番号</label>
              <input
                id="editStudentId"
                type="text"
                className="input-field"
                value={editStudentId}
                onChange={(e) => setEditStudentId(e.target.value)}
                required
                style={{ width: '100%', height: '46px', fontSize: '0.95rem' }}
              />
            </div>

            <div className="input-group" style={{ marginBottom: '1.25rem' }}>
              <label className="input-label" htmlFor="editName" style={{ fontSize: '0.9rem' }}>氏名</label>
              <input
                id="editName"
                type="text"
                className="input-field"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                style={{ width: '100%', height: '46px', fontSize: '0.95rem' }}
              />
            </div>

            {currentUser.role !== 'evaluator_only' && (
              <>
                <div className="input-group" style={{ marginBottom: '1.25rem' }}>
                  <label className="input-label" htmlFor="editTitle" style={{ fontSize: '0.9rem' }}>作品タイトル</label>
                  <input
                    id="editTitle"
                    type="text"
                    className="input-field"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    required={currentUser.role !== 'evaluator_only'}
                    style={{ width: '100%', height: '46px', fontSize: '0.95rem' }}
                  />
                </div>

                <div className="input-group" style={{ marginBottom: '2rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <label className="input-label" htmlFor="editImageInput" style={{ fontSize: '0.9rem' }}>作品画像</label>
                    <span className="badge" style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>任意</span>
                  </div>

                  {editImageUrl ? (
                    <div style={{ position: 'relative', borderRadius: '12px', overflow: 'hidden', border: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                      <img src={editImageUrl} alt="作品画像プレビュー" style={{ width: '100%', maxHeight: '260px', objectFit: 'contain', display: 'block' }} />
                      <button
                        type="button"
                        onClick={() => setEditImageUrl('')}
                        style={{
                          position: 'absolute',
                          top: '10px',
                          right: '10px',
                          background: 'rgba(15, 23, 42, 0.85)',
                          color: 'white',
                          border: 'none',
                          borderRadius: '50%',
                          width: '30px',
                          height: '30px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 'bold'
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <label
                      htmlFor="editImageInput"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1.8rem 1rem',
                        border: '2px dashed #CBD5E1',
                        borderRadius: '12px',
                        background: '#F8FAFC',
                        cursor: 'pointer',
                        textAlign: 'center'
                      }}
                    >
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '0.5rem' }}>
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                        <circle cx="8.5" cy="8.5" r="1.5"></circle>
                        <polyline points="21 15 16 10 5 21"></polyline>
                      </svg>
                      <span style={{ fontSize: '0.9rem', color: '#334155', fontWeight: 600 }}>クリックして画像をアップロード/変更</span>
                      <span style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.2rem' }}>PNG, JPG, GIF など</span>
                      <input
                        id="editImageInput"
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        style={{ display: 'none' }}
                      />
                    </label>
                  )}
                </div>
              </>
            )}

            <div style={{ display: 'flex', gap: '1rem', marginTop: '2.5rem' }}>
              <button 
                type="button" 
                className="btn btn-outline" 
                style={{ flex: 1, padding: '0.9rem' }}
                onClick={() => router.push('/list')}
              >
                キャンセル
              </button>
              <button type="submit" className="btn" disabled={submitting} style={{ flex: 1, padding: '0.9rem' }}>
                {submitting ? '保存中...' : '変更を保存'}
              </button>
            </div>
          </form>
        ) : (
          /* 他者の場合：評価フォーム */
          <form onSubmit={handleSubmitEvaluation} className="glass-panel" style={{ border: 'none', opacity: isLocked ? 0.7 : 1 }}>
            
            {/* 作品画像セクション */}
            {targetStudent.imageUrl && (
              <div style={{ marginBottom: '3rem' }}>
                <div className="input-label" style={{ marginBottom: '0.8rem', fontSize: '0.95rem' }}>作品画像</div>
                <div 
                  style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid #F1F5F9', background: '#F8FAFC', cursor: 'pointer', position: 'relative' }}
                  onClick={() => setIsImageModalOpen(true)}
                >
                  <img 
                    src={targetStudent.imageUrl} 
                    alt="作品画像" 
                    style={{ width: '100%', maxHeight: '400px', objectFit: 'contain', display: 'block', background: '#F8FAFC' }} 
                  />
                  <div style={{ position: 'absolute', bottom: '12px', right: '12px', background: 'rgba(15, 23, 42, 0.75)', color: 'white', padding: '0.4rem 0.8rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
                    拡大表示
                  </div>
                </div>
              </div>
            )}

            {/* 評価スライダー */}
            {evaluationItems.map(item => {
              const description = item.id === 'design'
                ? 'モデリングやアセットの配置，世界観などハコニワのデザイン性の評価'
                : item.id === 'interaction'
                ? 'プログラミングなどを用いて作成されたインタラクションの面白さやUI（ユーザインタフェース）の評価'
                : '';

              const isSliderDisabled = isLocked;

              return (
                <div key={item.id} style={{ marginBottom: '2.5rem', opacity: isSliderDisabled ? 0.6 : 1, transition: 'opacity 0.2s' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', alignItems: 'flex-end' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: '#0F172A' }}>
                      {item.id === 'design' && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z"></path><path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"></path><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>}
                      {item.id === 'interaction' && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>}
                      {item.label}
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '1.4rem', color: '#0F172A' }}>
                      {scores[item.id]} <span style={{ fontSize: '0.9rem', color: '#94a3b8', fontWeight: 500 }}>/ {item.max}</span>
                    </div>
                  </div>
                  {description && (
                    <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '1rem', lineHeight: '1.4' }}>
                      {description}
                    </div>
                  )}
                  <input 
                    type="range" 
                    className="range-slider"
                    min="0"
                    max={item.max}
                    value={scores[item.id] || 0}
                    disabled={isSliderDisabled}
                    onChange={(e) => {
                      if (!isSliderDisabled) handleScoreChange(item.id, parseInt(e.target.value, 10));
                    }}
                    style={{ cursor: isSliderDisabled ? 'not-allowed' : 'pointer' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', color: '#cbd5e1', fontSize: '0.75rem' }}>
                    <span>0</span>
                    <span>{item.max / 2}</span>
                    <span>{item.max}</span>
                  </div>
                </div>
              );
            })}

            {/* アクションボタン */}
            <div style={{ display: 'flex', gap: '1rem', marginTop: '4rem' }}>
              <button 
                type="button" 
                className="btn btn-outline" 
                style={{ flex: 1, padding: '1rem' }}
                onClick={() => router.push('/list')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.5rem' }}><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                {isLocked ? '一覧に戻る' : 'キャンセル'}
              </button>
              {!isLocked && (
                <button type="submit" className="btn" disabled={submitting || isLocked} style={{ flex: 1, padding: '1rem' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.5rem' }}><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
                  {submitting ? '送信中...' : '評価を送信'}
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* 画像拡大モーダル */}
      {isImageModalOpen && targetStudent?.imageUrl && (
        <div 
          style={{ position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.85)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', cursor: 'zoom-out' }}
          onClick={() => setIsImageModalOpen(false)}
        >
          <div style={{ position: 'relative', maxWidth: '95vw', maxHeight: '95vh' }}>
            <img 
              src={targetStudent.imageUrl} 
              alt="作品画像拡大" 
              style={{ width: '100%', height: '100%', maxHeight: '90vh', objectFit: 'contain', borderRadius: '8px' }} 
            />
            <button
              style={{ position: 'absolute', top: '-12px', right: '-12px', background: 'white', color: '#0F172A', border: 'none', borderRadius: '50%', width: '32px', height: '32px', fontWeight: 'bold', cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.3)' }}
              onClick={() => setIsImageModalOpen(false)}
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
