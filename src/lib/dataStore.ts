import { Redis } from '@upstash/redis';
import fs from 'fs/promises';
import path from 'path';

const studentsFilePath = path.join(process.cwd(), 'data', 'students.json');
const evaluationsFilePath = path.join(process.cwd(), 'data', 'evaluations.json');

export type Student = {
  id: string;          // 一意なID (ex: UUID or 学籍番号)
  studentId: string;   // 学籍番号 または 教員/TA ID
  name: string;        // 氏名
  title: string;       // 作品タイトル
  imageUrl?: string;   // 作品画像のBase64/URLデータ (任意)
  isLocked?: boolean;  // 評価が確定（ロック）されているかどうか
  group?: 'A' | 'B' | 'C'; // 所属グループ
  role?: 'student' | 'evaluator_only'; // 'student': 発表生徒, 'evaluator_only': TA・教授等評価専用
};

export type Evaluation = {
  id: string;
  evaluatorId: string; // 評価者のID (ログイン中のStudent id)
  targetId: string;    // 評価対象のID
  scores: {
    [itemId: string]: number; // 例: { "design": 8, "interaction": 9 }
  };
  presentationStatus?: 'normal' | 'self' | 'absent'; // 発表ステータス
  createdAt: string;
};

// Upstash Redis の環境変数が設定されているか判定
const useRedis = Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

const redis = useRedis
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : null;

// JSONファイル読み込み関数（ローカルフォールバック用）
async function readJsonFile<T>(filePath: string): Promise<T[]> {
  try {
    const data = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(data);
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

// JSONファイル書き込み関数（ローカルフォールバック用）
async function writeJsonFile<T>(filePath: string, data: T[]): Promise<void> {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export const dataStore = {
  // 一覧・管理画面用：画像データ(imageUrl)を含まない軽量な生徒リストを返す
  getStudents: async (): Promise<Student[]> => {
    if (redis) {
      const mapData = await redis.hgetall<Record<string, Student>>('students_map');
      if (mapData && Object.keys(mapData).length > 0) {
        return Object.values(mapData).map(({ imageUrl, ...rest }) => rest);
      }

      // 旧形式（'students' 配列キー）からの自動マイグレーション
      const legacyData = await redis.get<Student[]>('students');
      if (legacyData && legacyData.length > 0) {
        const studentMap: Record<string, Student> = {};
        const imageMap: Record<string, string> = {};
        const lightStudents = legacyData.map(({ imageUrl, ...rest }) => {
          studentMap[rest.id] = rest;
          if (imageUrl) {
            imageMap[rest.id] = imageUrl;
          }
          return rest;
        });
        try {
          await redis.hset('students_map', studentMap);
          if (Object.keys(imageMap).length > 0) {
            await redis.hset('student_images', imageMap);
          }
          await redis.del('students');
        } catch (err) {
          console.error('Failed to migrate legacy students to students_map:', err);
        }
        return lightStudents;
      }

      return [];
    }
    const list = await readJsonFile<Student>(studentsFilePath);
    return list.map(({ imageUrl, ...rest }) => rest);
  },

  // 特定の生徒1人分の軽量データを高速取得する（HGET）
  getStudentById: async (id: string): Promise<Student | undefined> => {
    if (redis) {
      const student = await redis.hget<Student>('students_map', id);
      if (student) {
        const { imageUrl, ...rest } = student;
        return rest;
      }
      // マイグレーション前の場合は全件取得経由でマイグレーション＆検索
      const all = await dataStore.getStudents();
      return all.find((s) => s.id === id);
    }
    const list = await readJsonFile<Student>(studentsFilePath);
    const found = list.find((s) => s.id === id);
    if (!found) return undefined;
    const { imageUrl, ...rest } = found;
    return rest;
  },

  // 生徒1人分のデータをアトミックに保存・更新する（同時登録・同時更新での上書き競合を防止）
  saveStudent: async (student: Student): Promise<void> => {
    const { imageUrl, ...lightStudent } = student;
    if (redis) {
      await redis.hset('students_map', { [lightStudent.id]: lightStudent });
      return;
    }
    const list = await readJsonFile<Student>(studentsFilePath);
    const idx = list.findIndex((s) => s.id === lightStudent.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...lightStudent };
    } else {
      list.push(lightStudent);
    }
    await writeJsonFile(studentsFilePath, list);
  },

  // 個別評価画面用：特定の生徒1人分の画像データのみを取得する
  getStudentImage: async (id: string): Promise<string | undefined> => {
    if (redis) {
      const img = await redis.hget<string>('student_images', id);
      if (img) return img;
      return undefined;
    }
    const list = await readJsonFile<Student>(studentsFilePath);
    return list.find((s) => s.id === id)?.imageUrl;
  },

  // 特定の生徒の画像データをアトミックに保存・更新する
  saveStudentImage: async (id: string, imageUrl: string): Promise<void> => {
    if (redis) {
      if (imageUrl) {
        await redis.hset('student_images', { [id]: imageUrl });
      } else {
        await redis.hdel('student_images', id);
      }
      return;
    }
    const list = await readJsonFile<Student>(studentsFilePath);
    const idx = list.findIndex((s) => s.id === id);
    if (idx >= 0) {
      list[idx].imageUrl = imageUrl;
      await writeJsonFile(studentsFilePath, list);
    }
  },

  // 特定の生徒1人を削除する
  deleteStudent: async (id: string): Promise<void> => {
    if (redis) {
      await redis.hdel('students_map', id);
      await redis.hdel('student_images', id);
      return;
    }
    let list = await readJsonFile<Student>(studentsFilePath);
    list = list.filter((s) => s.id !== id);
    await writeJsonFile(studentsFilePath, list);
  },

  // 全評価リストを取得する（旧形式からの自動マイグレーション付き）
  getEvaluations: async (): Promise<Evaluation[]> => {
    if (redis) {
      const mapData = await redis.hgetall<Record<string, Evaluation>>('evaluations_map');
      if (mapData && Object.keys(mapData).length > 0) {
        return Object.values(mapData);
      }

      // 旧形式（'evaluations' 配列キー）からの自動マイグレーション
      const legacyData = await redis.get<Evaluation[]>('evaluations');
      if (legacyData && legacyData.length > 0) {
        const evalMap: Record<string, Evaluation> = {};
        legacyData.forEach((ev) => {
          const key = `${ev.evaluatorId}_${ev.targetId}`;
          evalMap[key] = ev;
        });
        try {
          await redis.hset('evaluations_map', evalMap);
          await redis.del('evaluations');
        } catch (err) {
          console.error('Failed to migrate legacy evaluations to evaluations_map:', err);
        }
        return Object.values(evalMap);
      }

      return [];
    }
    return readJsonFile<Evaluation>(evaluationsFilePath);
  },

  // 特定の評価1件をピンポイント取得する（HGET）
  getEvaluation: async (evaluatorId: string, targetId: string): Promise<Evaluation | undefined> => {
    if (redis) {
      const key = `${evaluatorId}_${targetId}`;
      const ev = await redis.hget<Evaluation>('evaluations_map', key);
      if (ev) return ev;
      // マイグレーション前の場合は全件取得経由でフォールバック
      const legacy = await redis.get<Evaluation[]>('evaluations');
      if (legacy && legacy.length > 0) {
        const all = await dataStore.getEvaluations();
        return all.find((e) => e.evaluatorId === evaluatorId && e.targetId === targetId);
      }
      return undefined;
    }
    const evaluations = await readJsonFile<Evaluation>(evaluationsFilePath);
    return evaluations.find((e) => e.evaluatorId === evaluatorId && e.targetId === targetId);
  },

  // 評価1件をアトミックに保存・更新する（複数人の同時送信でも絶対に上書き消失しない HSET 方式）
  saveEvaluation: async (evaluation: Evaluation): Promise<void> => {
    if (redis) {
      const key = `${evaluation.evaluatorId}_${evaluation.targetId}`;
      await redis.hset('evaluations_map', { [key]: evaluation });
      return;
    }
    const evaluations = await readJsonFile<Evaluation>(evaluationsFilePath);
    const idx = evaluations.findIndex(
      (e) => e.evaluatorId === evaluation.evaluatorId && e.targetId === evaluation.targetId
    );
    if (idx >= 0) {
      evaluations[idx] = evaluation;
    } else {
      evaluations.push(evaluation);
    }
    await writeJsonFile(evaluationsFilePath, evaluations);
  },

  // 特定の生徒に関連する評価を削除する
  deleteEvaluationsByStudent: async (studentId: string): Promise<void> => {
    if (redis) {
      const all = await dataStore.getEvaluations();
      const keysToDelete = all
        .filter((e) => e.evaluatorId === studentId || e.targetId === studentId)
        .map((e) => `${e.evaluatorId}_${e.targetId}`);
      if (keysToDelete.length > 0) {
        await redis.hdel('evaluations_map', ...keysToDelete);
      }
      return;
    }
    let evaluations = await readJsonFile<Evaluation>(evaluationsFilePath);
    evaluations = evaluations.filter((e) => e.evaluatorId !== studentId && e.targetId !== studentId);
    await writeJsonFile(evaluationsFilePath, evaluations);
  },

  // 全データをリセットする
  clearAllData: async (): Promise<void> => {
    if (redis) {
      await redis.del('students', 'students_map', 'student_images', 'evaluations', 'evaluations_map');
      return;
    }
    await writeJsonFile(studentsFilePath, []);
    await writeJsonFile(evaluationsFilePath, []);
  },
};
