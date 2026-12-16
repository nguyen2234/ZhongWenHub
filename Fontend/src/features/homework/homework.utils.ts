export function isHomeworkPastDue(dueDate?: string | null, now = Date.now()): boolean {
  if (!dueDate) return false;
  const deadline = Date.parse(dueDate);
  return Number.isFinite(deadline) && deadline < now;
}

export function mapBackendHomeworkQuestionType(rawType?: string): { exerciseType: 'multiple-choice' | 'fill-blank' | 'sentence-order' | 'matching'; supported: boolean; reason?: string } {
  switch ((rawType ?? '').trim().toUpperCase()) {
    case 'SINGLE_CHOICE':
    case 'TRUE_FALSE':
      return { exerciseType: 'multiple-choice', supported: true };
    case 'FILL_BLANK':
    case 'ESSAY':
      return { exerciseType: 'fill-blank', supported: true };
    case 'SENTENCE_ORDER':
      return { exerciseType: 'sentence-order', supported: true };
    case 'MATCHING':
      return { exerciseType: 'matching', supported: true };
    case 'MULTIPLE_CHOICE':
      return { exerciseType: 'multiple-choice', supported: false, reason: 'Backend chỉ nhận một selectedOption cho mỗi câu; dạng chọn nhiều chưa có payload tương ứng.' };
    default:
      return { exerciseType: 'multiple-choice', supported: false, reason: 'Dạng câu hỏi này chưa có mapping an toàn cho submission API.' };
  }
}
