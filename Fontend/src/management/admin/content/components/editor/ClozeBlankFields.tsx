import type { ClozeBlank } from '../../../../../features/exercise-engine/types';

interface ClozeBlankFieldsProps {
  blanks: ClozeBlank[];
  onChange: (blanks: ClozeBlank[]) => void;
  inputClassName: string;
}

export function ClozeBlankFields({ blanks, onChange, inputClassName }: ClozeBlankFieldsProps) {
  const update = (index: number, changes: Partial<ClozeBlank>) =>
    onChange(blanks.map((blank, i) => i === index ? { ...blank, ...changes } : blank));
  const add = () => {
    let id = 1;
    while (blanks.some((blank) => blank.id === String(id))) id++;
    onChange([...blanks, { id: String(id), answer: '', options: [] }]);
  };

  return <div style={{ display: 'grid', gap: 8 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <strong style={{ fontSize: 12 }}>Đáp án theo thứ tự chỗ trống</strong>
      <button type="button" className="ds-btn ds-btn-ghost ds-btn-xs" onClick={add}>Thêm chỗ trống</button>
    </div>
    {blanks.map((blank, index) => <div key={blank.id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <input className={inputClassName} aria-label={`Đáp án ${index + 1}`} value={blank.answer ?? ''}
        onChange={(event) => update(index, { answer: event.target.value })} placeholder={`Đáp án ${index + 1}`} style={{ minWidth: 0, flex: 1 }} />
      <input className={inputClassName} aria-label={`Lựa chọn ${index + 1}`} value={blank.options?.join(',') ?? ''}
        onChange={(event) => update(index, { options: event.target.value.split(',') })}
        placeholder="Lựa chọn, ngăn cách bằng dấu phẩy (tùy chọn)" style={{ minWidth: 0, flex: 2 }} />
      {blanks.length > 1 && <button type="button" className="ds-btn ds-btn-ghost ds-btn-xs"
        onClick={() => onChange(blanks.filter((_, i) => i !== index))}>Xóa</button>}
    </div>)}
  </div>;
}
