import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, LockKeyhole, LockKeyholeOpen, MoreHorizontal, Pencil, Trash2, CalendarCheck } from 'lucide-react';
import type { TeacherListItem, TeacherSort, TeacherSortField } from '../types/teacher.types';
import { SPECIALIZATION_META } from '../types/teacher.types';

type Props = {
  teachers: TeacherListItem[];
  selectedIds: string[];
  sort: TeacherSort;
  onSortChange: (field: TeacherSortField) => void;
  onToggleSelectAll: (checked: boolean) => void;
  onToggleSelectTeacher: (id: string, checked: boolean) => void;
  onSelectTeacher: (teacher: TeacherListItem) => void;
  onEditTeacher: (teacher: TeacherListItem) => void;
  onChangeTeachingStatus: (teacher: TeacherListItem) => void;
  onToggleLockAccount: (teacher: TeacherListItem) => void;
  onDeleteTeacher: (teacher: TeacherListItem) => void;
};

const teachingLabel = { ACTIVE: 'Đang giảng dạy', ON_LEAVE: 'Tạm nghỉ', INACTIVE: 'Ngừng giảng dạy' };
const accountLabel = { ACTIVE: 'Hoạt động', PENDING: 'Chờ duyệt', LOCKED: 'Bị khóa', INACTIVE: 'Ngưng hoạt động' };

export function A04TeacherList({ teachers, selectedIds, sort, onSortChange, onToggleSelectAll, onToggleSelectTeacher, onSelectTeacher, onEditTeacher, onChangeTeachingStatus, onToggleLockAccount, onDeleteTeacher }: Props) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const sortIcon = (field: TeacherSortField) => sort.field === field ? sort.direction === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} /> : null;
  const actions = (teacher: TeacherListItem) => <>
    <button type="button" aria-label={`Xem ${teacher.name}`} onClick={() => onSelectTeacher(teacher)}><Eye size={15} /> <span>Xem</span></button>
    <button type="button" aria-label={`Sửa ${teacher.name}`} onClick={() => onEditTeacher(teacher)}><Pencil size={15} /> <span>Sửa</span></button>
    <button type="button" aria-label={`Đổi trạng thái giảng dạy của ${teacher.name}`} onClick={() => onChangeTeachingStatus(teacher)}><CalendarCheck size={15} /> <span>Trạng thái dạy</span></button>
    <button type="button" aria-label={`${teacher.accountStatus === 'LOCKED' ? 'Mở khóa' : 'Khóa'} ${teacher.name}`} className={teacher.accountStatus === 'LOCKED' ? '' : 'a04-danger'} onClick={() => onToggleLockAccount(teacher)}>{teacher.accountStatus === 'LOCKED' ? <LockKeyholeOpen size={15} /> : <LockKeyhole size={15} />} <span>{teacher.accountStatus === 'LOCKED' ? 'Mở khóa' : 'Khóa'}</span></button>
    <button type="button" aria-label={`Vô hiệu hóa ${teacher.name}`} className="a04-danger" onClick={() => onDeleteTeacher(teacher)}><Trash2 size={15} /> <span>Vô hiệu hóa</span></button>
  </>;
  return <section className="a04-list" aria-label="Danh sách giáo viên"><div className="a04-table-wrap"><table><thead><tr>
    <th className="a04-checkbox"><input type="checkbox" aria-label="Chọn tất cả giáo viên trên trang" checked={teachers.length > 0 && teachers.every(item => selectedIds.includes(item.id))} onChange={event => onToggleSelectAll(event.target.checked)} /></th>
    <th><button type="button" onClick={() => onSortChange('name')}>Giáo viên {sortIcon('name')}</button></th><th>Cấp độ / chuyên môn</th><th>Giảng dạy</th><th>Tài khoản</th>
    <th><button type="button" onClick={() => onSortChange('classCount')}>Lớp {sortIcon('classCount')}</button></th><th><button type="button" onClick={() => onSortChange('studentCount')}>Học viên {sortIcon('studentCount')}</button></th><th><button type="button" onClick={() => onSortChange('joinedDate')}>Tham gia {sortIcon('joinedDate')}</button></th><th>Thao tác</th>
  </tr></thead><tbody>{teachers.map(teacher => <tr key={teacher.id} className={selectedIds.includes(teacher.id) ? 'a04-selected' : ''}><td className="a04-checkbox"><input type="checkbox" aria-label={`Chọn ${teacher.name}`} checked={selectedIds.includes(teacher.id)} onChange={event => onToggleSelectTeacher(teacher.id,event.target.checked)} /></td><td><button type="button" className="a04-person" onClick={() => onSelectTeacher(teacher)}><span className="a04-avatar">{teacher.name.trim().slice(0,2).toUpperCase()}</span><span><strong>{teacher.name}</strong><small>{teacher.email}</small></span></button></td><td><div className="a04-specialty"><strong>{teacher.teachingLevels.join(', ') || '—'}</strong><small>{teacher.specializations.map(item => SPECIALIZATION_META[item]?.shortLabel || item).join(' · ') || 'Chưa cập nhật'}</small></div></td><td><span className={`a04-status a04-status--${teacher.teachingStatus.toLowerCase()}`}>{teachingLabel[teacher.teachingStatus]}</span></td><td><span className={`a04-status a04-status--${teacher.accountStatus.toLowerCase()}`}>{accountLabel[teacher.accountStatus]}</span></td><td>{teacher.classCount}</td><td>{teacher.studentCount}</td><td>{teacher.joinedAt}</td><td className="a04-row-actions">{actions(teacher)}</td></tr>)}</tbody></table></div>
    <div className="a04-mobile-list">{teachers.map(teacher => <article key={teacher.id} className="a04-mobile-row"><div className="a04-mobile-top"><input className="a04-mobile-select" type="checkbox" aria-label={`Chọn ${teacher.name}`} checked={selectedIds.includes(teacher.id)} onChange={event => onToggleSelectTeacher(teacher.id,event.target.checked)} /><button type="button" className="a04-person" onClick={() => onSelectTeacher(teacher)}><span className="a04-avatar">{teacher.name.trim().slice(0,2).toUpperCase()}</span><span><strong>{teacher.name}</strong><small>{teacher.email}</small></span></button><div className="a04-mobile-menu"><button type="button" aria-label={`Thao tác với ${teacher.name}`} aria-expanded={openMenuId === teacher.id} onClick={() => setOpenMenuId(openMenuId === teacher.id ? null : teacher.id)}><MoreHorizontal size={19} /></button>{openMenuId === teacher.id && <div className="a04-mobile-popover" onClick={() => setOpenMenuId(null)}>{actions(teacher)}</div>}</div></div><div className="a04-mobile-meta"><span>{teachingLabel[teacher.teachingStatus]}</span><span>{accountLabel[teacher.accountStatus]}</span><span>{teacher.classCount} lớp · {teacher.studentCount} học viên</span></div><div className="a04-mobile-sub">{teacher.teachingLevels.join(', ')} · {teacher.specializations.map(item => SPECIALIZATION_META[item]?.shortLabel || item).join(', ')}</div></article>)}</div>
  </section>;
}
