export type EvaluationItem = {
  id: string;
  label: string;
  max: number;
};

// 評価項目の定義
// ここを変更するだけで評価画面の項目や、集計テーブルの表示が動的に変わります。
export const evaluationItems: EvaluationItem[] = [
  { id: 'design', label: 'デザイン点', max: 10 },
  { id: 'interaction', label: 'インタラクション点', max: 10 },
];
