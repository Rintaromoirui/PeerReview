"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { compressImageFile } from '@/lib/imageUtils';

export default function Home() {
  const router = useRouter();
  const [role, setRole] = useState<'student' | 'evaluator_only'>('student');
  const [group, setGroup] = useState<'A' | 'B' | 'C'>('A');
  const [formData, setFormData] = useState({
    studentId: '',
    name: '',
    title: '',
  });
  const [imageUrl, setImageUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const dataUrl = await compressImageFile(file);
      setImageUrl(dataUrl);
    } catch {
      setError('画像の読み込みに失敗しました');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (role === 'student' && !formData.studentId) {
      setError('学籍番号を入力してください');
      return;
    }

    if (!formData.name) {
      setError('氏名を入力してください');
      return;
    }

    if (role === 'student' && !formData.title) {
      setError('作品タイトルを入力してください');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ...formData,
          imageUrl,
          group,
          role
        })
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || '登録に失敗しました');
      }

      localStorage.setItem('currentUser', JSON.stringify(data));
      router.push('/list');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--background)', padding: '2rem 1rem' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '800px' }}>
        
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '2rem', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.8rem' }}>
            <div style={{ background: '#0F172A', color: 'white', padding: '8px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            </div>
            <span style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0F172A' }}>PeerReview</span>
          </div>
          <h1 style={{ fontSize: 'clamp(1.3rem, 4.5vw, 1.8rem)', fontWeight: 800, color: '#0F172A', marginBottom: '0.2rem', wordBreak: 'keep-all' }}>演習実験相互評価フォーム</h1>
        </div>

        {/* 区分切替タブ */}
        <div style={{ display: 'flex', background: '#F1F5F9', padding: '4px', borderRadius: '12px', marginBottom: '1.8rem' }}>
          <button
            type="button"
            onClick={() => setRole('student')}
            style={{
              flex: 1,
              padding: '0.7rem 0.5rem',
              borderRadius: '9px',
              border: 'none',
              background: role === 'student' ? '#FFFFFF' : 'transparent',
              color: role === 'student' ? '#0F172A' : '#64748b',
              fontWeight: role === 'student' ? 700 : 500,
              fontSize: 'clamp(0.85rem, 3.5vw, 0.95rem)',
              cursor: 'pointer',
              boxShadow: role === 'student' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap'
            }}
          >
            発表 & 評価
          </button>
          <button
            type="button"
            onClick={() => setRole('evaluator_only')}
            style={{
              flex: 1,
              padding: '0.7rem 0.5rem',
              borderRadius: '9px',
              border: 'none',
              background: role === 'evaluator_only' ? '#FFFFFF' : 'transparent',
              color: role === 'evaluator_only' ? '#0F172A' : '#64748b',
              fontWeight: role === 'evaluator_only' ? 700 : 500,
              fontSize: 'clamp(0.85rem, 3.5vw, 0.95rem)',
              cursor: 'pointer',
              boxShadow: role === 'evaluator_only' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap'
            }}
          >
            評価のみ
          </button>
        </div>
        
        {error && <div style={{ color: 'var(--danger)', marginBottom: '1.5rem', textAlign: 'center', fontSize: '0.9rem', fontWeight: 600 }}>{error}</div>}

        <form onSubmit={handleSubmit}>

          {/* グループ選択ボタン */}
          <div className="input-group" style={{ marginBottom: '1.8rem' }}>
            <label className="input-label" style={{ fontSize: '0.9rem', marginBottom: '0.5rem' }}>グループ</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
              {(['A', 'B', 'C'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroup(g)}
                  style={{
                    padding: '0.75rem 0.25rem',
                    borderRadius: '10px',
                    border: group === g ? '2px solid #0F172A' : '1px solid #E2E8F0',
                    background: group === g ? '#0F172A' : '#FFFFFF',
                    color: group === g ? '#FFFFFF' : '#64748b',
                    fontWeight: 700,
                    fontSize: 'clamp(0.85rem, 3.5vw, 1.05rem)',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    textAlign: 'center'
                  }}
                >
                  {g} グループ
                </button>
              ))}
            </div>
          </div>

          {/* 学籍番号（発表&評価のみ） & 氏名の配置 */}
          <div className={role === 'student' ? 'form-grid' : ''} style={{ marginBottom: '1rem' }}>
            {role === 'student' && (
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" htmlFor="studentId" style={{ fontSize: '0.9rem' }}>学籍番号</label>
                <div style={{ position: 'relative' }}>
                  <div style={{ position: 'absolute', top: '50%', left: '0.9rem', transform: 'translateY(-50%)', color: '#cbd5e1' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" y1="9" x2="20" y2="9"></line><line x1="4" y1="15" x2="20" y2="15"></line><line x1="10" y1="3" x2="8" y2="21"></line><line x1="16" y1="3" x2="14" y2="21"></line></svg>
                  </div>
                  <input 
                    id="studentId"
                    name="studentId"
                    type="text" 
                    className="input-field" 
                    style={{ width: '100%', paddingLeft: '2.6rem', paddingRight: '0.8rem', height: '46px', fontSize: '0.95rem' }}
                    placeholder="例: 11162XXXXX"
                    value={formData.studentId}
                    onChange={handleChange}
                    required={role === 'student'}
                  />
                </div>
              </div>
            )}

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label" htmlFor="name" style={{ fontSize: '0.9rem' }}>氏名</label>
              <div style={{ position: 'relative' }}>
                <div style={{ position: 'absolute', top: '50%', left: '0.9rem', transform: 'translateY(-50%)', color: '#cbd5e1' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                </div>
                <input 
                  id="name"
                  name="name"
                  type="text" 
                  className="input-field" 
                  style={{ width: '100%', paddingLeft: '2.6rem', paddingRight: '0.8rem', height: '46px', fontSize: '0.95rem' }}
                  placeholder="例: 山田 太郎"
                  value={formData.name}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>
          </div>

          {/* 生徒のみ作品タイトルと画像アップロード入力可能 */}
          {role === 'student' && (
            <>
              <div className="input-group" style={{ marginBottom: '1.25rem', marginTop: '1rem' }}>
                <label className="input-label" htmlFor="title" style={{ fontSize: '0.9rem' }}>作品タイトル</label>
                <div style={{ position: 'relative' }}>
                  <div style={{ position: 'absolute', top: '50%', left: '0.9rem', transform: 'translateY(-50%)', color: '#cbd5e1' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                  </div>
                  <input 
                    id="title"
                    name="title"
                    type="text" 
                    className="input-field" 
                    style={{ width: '100%', paddingLeft: '2.6rem', paddingRight: '0.8rem', height: '46px', fontSize: '0.95rem' }}
                    placeholder="例: Unityアクションゲーム"
                    value={formData.title}
                    onChange={handleChange}
                    required={role === 'student'}
                  />
                </div>
              </div>

              {/* 画像アップロード欄 */}
              <div className="input-group" style={{ marginBottom: '2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <label className="input-label" htmlFor="imageInput" style={{ fontSize: '0.9rem' }}>作品画像</label>
                  <span className="badge" style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>任意</span>
                </div>
                
                {imageUrl ? (
                  <div style={{ position: 'relative', borderRadius: '12px', overflow: 'hidden', border: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                    <img src={imageUrl} alt="作品画像プレビュー" style={{ width: '100%', maxHeight: '240px', objectFit: 'contain', display: 'block', background: '#F8FAFC' }} />
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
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
                    htmlFor="imageInput"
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
                      transition: 'all 0.2s',
                      textAlign: 'center'
                    }}
                  >
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '0.5rem' }}>
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                      <circle cx="8.5" cy="8.5" r="1.5"></circle>
                      <polyline points="21 15 16 10 5 21"></polyline>
                    </svg>
                    <span style={{ fontSize: '0.9rem', color: '#334155', fontWeight: 600 }}>クリックして画像をアップロード</span>
                    <span style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.2rem' }}>PNG, JPG, GIF など</span>
                    <input
                      id="imageInput"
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

          <button type="submit" className="btn" disabled={loading} style={{ width: '100%', padding: '0.95rem', fontSize: '1rem', marginTop: role === 'evaluator_only' ? '1.5rem' : '0' }}>
            {loading ? '登録中...' : `【${group}グループ】として進む →`}
          </button>
        </form>
      </div>
    </div>
  );
}
