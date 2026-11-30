import { NextResponse } from 'next/server';
import { dataStore, Evaluation } from '@/lib/dataStore';
import crypto from 'crypto';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const evaluatorId = searchParams.get('evaluatorId');
    const targetId = searchParams.get('targetId');

    // 評価者IDと対象者IDの両方が指定された場合は1件のみピンポイント取得（超軽量）
    if (evaluatorId && targetId) {
      const evaluation = await dataStore.getEvaluation(evaluatorId, targetId);
      return NextResponse.json(evaluation ? [evaluation] : []);
    }

    const evaluations = await dataStore.getEvaluations();

    if (evaluatorId) {
      return NextResponse.json(evaluations.filter((e) => e.evaluatorId === evaluatorId));
    }

    if (targetId) {
      return NextResponse.json(evaluations.filter((e) => e.targetId === targetId));
    }

    return NextResponse.json(evaluations);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to fetch evaluations' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { evaluatorId, targetId, scores, presentationStatus } = body;

    if (!evaluatorId || !targetId || !scores) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // 評価者がロック済みかどうかを1件ピンポイント取得でチェック（HGET）
    const evaluator = await dataStore.getStudentById(evaluatorId);
    if (evaluator && evaluator.isLocked) {
      return NextResponse.json({ error: '評価は確定済みのため変更できません' }, { status: 403 });
    }

    const currentEvaluation: Evaluation = {
      id: `${evaluatorId}_${targetId}` || crypto.randomUUID(),
      evaluatorId,
      targetId,
      scores,
      presentationStatus: presentationStatus || 'normal',
      createdAt: new Date().toISOString(),
    };

    // 1件のみをアトミックに保存・上書き（他者の同時送信と絶対に競合しない HSET 方式）
    await dataStore.saveEvaluation(currentEvaluation);

    return NextResponse.json(currentEvaluation);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to save evaluation' }, { status: 500 });
  }
}
