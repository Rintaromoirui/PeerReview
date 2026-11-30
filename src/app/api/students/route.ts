import { NextResponse } from 'next/server';
import { dataStore, Student } from '@/lib/dataStore';
import crypto from 'crypto';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const light = searchParams.get('light') === 'true';
    const group = searchParams.get('group');
    const selfId = searchParams.get('selfId');

    // id指定がある場合は対象生徒1人分の情報を返す（light=trueの場合は画像なし）
    if (id) {
      const student = await dataStore.getStudentById(id);
      if (!student) {
        return NextResponse.json({ error: 'Student not found' }, { status: 404 });
      }
      if (light) {
        return NextResponse.json(student);
      }
      const imageUrl = await dataStore.getStudentImage(id);
      return NextResponse.json({
        ...student,
        imageUrl: imageUrl || '',
      });
    }

    // 一覧・管理画面用には画像データを含まない軽量リストを返す
    const students = await dataStore.getStudents();

    if (group) {
      return NextResponse.json(
        students.filter((s) => (s.group || 'A') === group || (selfId && s.id === selfId))
      );
    }

    return NextResponse.json(students);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to fetch students' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { studentId, name, title, imageUrl, group, role } = body;

    const userRole = role || 'student';
    const userGroup = group || 'A';
    const displayTitle = userRole === 'evaluator_only' ? (title || '評価専任') : title;
    const normalizedStudentId = userRole === 'evaluator_only' ? (studentId || '---') : studentId;

    if (!name || (userRole === 'student' && (!studentId || !displayTitle))) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const students = await dataStore.getStudents();
    const existing = students.find((s) =>
      userRole === 'evaluator_only'
        ? s.role === 'evaluator_only' && s.name === name && s.group === userGroup
        : s.studentId === normalizedStudentId
    );

    const currentStudent: Student = existing
      ? {
          ...existing,
          studentId: normalizedStudentId,
          name,
          title: displayTitle,
          group: userGroup,
          role: userRole,
        }
      : {
          id: crypto.randomUUID(),
          studentId: normalizedStudentId,
          name,
          title: displayTitle,
          group: userGroup,
          role: userRole,
        };

    // 1人分のレコードのみをアトミックに保存（同時登録での上書き消失を防止）
    await dataStore.saveStudent(currentStudent);

    if (imageUrl !== undefined) {
      await dataStore.saveStudentImage(currentStudent.id, imageUrl);
    }

    return NextResponse.json(currentStudent);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to register student' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (searchParams.get('all') === 'true') {
      await dataStore.clearAllData();
      return NextResponse.json({ success: true, message: 'All data deleted' });
    }

    if (!id) {
      return NextResponse.json({ error: 'Missing ID' }, { status: 400 });
    }

    await dataStore.deleteStudent(id);
    await dataStore.deleteEvaluationsByStudent(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to delete student' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { id, isLocked, studentId, name, title, imageUrl } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing student ID' }, { status: 400 });
    }

    const existing = await dataStore.getStudentById(id);
    if (!existing) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }

    const updatedStudent: Student = {
      ...existing,
      ...(isLocked !== undefined ? { isLocked } : {}),
      ...(studentId !== undefined ? { studentId } : {}),
      ...(name !== undefined ? { name } : {}),
      ...(title !== undefined ? { title } : {}),
    };

    // 1人分のみをアトミックに更新（HSET）
    await dataStore.saveStudent(updatedStudent);

    if (imageUrl !== undefined) {
      await dataStore.saveStudentImage(id, imageUrl);
    }

    return NextResponse.json(updatedStudent);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to update student' }, { status: 500 });
  }
}
