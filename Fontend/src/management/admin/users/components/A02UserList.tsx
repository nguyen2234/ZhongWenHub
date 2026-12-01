import { useState } from 'react';
import { ArrowDown, ArrowUp, MoreHorizontal, Pencil, Eye, LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import type { UserListItem, UserSort, UserSortField } from '../types/user.types';

type Props = {
  users: UserListItem[];
  selectedIds: string[];
  sort: UserSort;
  onSortChange: (field: UserSortField) => void;
  onToggleSelectAll: (checked: boolean) => void;
  onToggleSelectUser: (id: string, checked: boolean) => void;
  onSelectUser: (user: UserListItem) => void;
  onEditUser: (user: UserListItem) => void;
  onLockUnlockUser: (user: UserListItem) => void;
  onResetFilters: () => void;
};

const isProtectedAdmin = (user: UserListItem) =>
  user.email.toLowerCase() === 'admin@gmail.com' || user.roles?.includes('ADMIN') || user.role === 'ADMIN';

const canUseWallet = (user: UserListItem) => ['STUDENT', 'TEACHER'].includes((user.roles?.[0] || user.role || 'STUDENT').toUpperCase());

const roleLabel: Record<string, string> = {
  ADMIN: 'Quản trị viên', TEACHER: 'Giáo viên', CONTENT_MANAGER: 'Quản lý nội dung', SUPPORT: 'Hỗ trợ viên', STUDENT: 'Học viên',
};
const statusLabel: Record<string, string> = { ACTIVE: 'Hoạt động', INACTIVE: 'Ngưng hoạt động', PENDING: 'Chờ duyệt', LOCKED: 'Bị khóa' };

export function A02UserList({ users, selectedIds, sort, onSortChange, onToggleSelectAll, onToggleSelectUser, onSelectUser, onEditUser, onLockUnlockUser, onResetFilters }: Props) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const sortedIcon = (field: UserSortField) => sort.field === field ? sort.direction === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} /> : null;

  if (users.length === 0) return <div className="a02-empty"><strong>Không tìm thấy người dùng</strong><span>Không có tài khoản phù hợp với bộ lọc hiện tại.</span><button type="button" onClick={onResetFilters}>Đặt lại bộ lọc</button></div>;

  return <div className="a02-list">
    <div className="a02-table-scroll"><table className="a02-table"><thead><tr>
      <th className="a02-check"><input type="checkbox" aria-label="Chọn tất cả người dùng trên trang" checked={users.every(user => selectedIds.includes(user.id))} onChange={event => onToggleSelectAll(event.target.checked)} /></th>
      <th><button type="button" onClick={() => onSortChange('name')}>Người dùng {sortedIcon('name')}</button></th>
      <th>Vai trò</th><th>Trạng thái</th><th>Gói / số dư</th>
      <th><button type="button" onClick={() => onSortChange('hskLevel')}>Trình độ {sortedIcon('hskLevel')}</button></th>
      <th><button type="button" onClick={() => onSortChange('joinedDate')}>Tham gia {sortedIcon('joinedDate')}</button></th>
      <th className="a02-actions-head">Thao tác</th>
    </tr></thead><tbody>{users.map(user => {
      const eligible = canUseWallet(user);
      const locked = user.status === 'LOCKED' || user.status === 'INACTIVE';
      const role = (user.roles?.[0] || user.role || 'STUDENT').toUpperCase();
      return <tr key={user.id} className={selectedIds.includes(user.id) ? 'a02-selected' : ''}>
        <td className="a02-check"><input type="checkbox" aria-label={`Chọn ${user.name}`} checked={selectedIds.includes(user.id)} onChange={event => onToggleSelectUser(user.id, event.target.checked)} /></td>
        <td><button type="button" className="a02-person" onClick={() => onSelectUser(user)}><span className="a02-avatar">{user.name.trim().slice(0, 2).toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></button></td>
        <td>{roleLabel[role] || role}</td><td><span className={`a02-status a02-status--${user.status.toLowerCase()}`}>{statusLabel[user.status] || user.status}</span></td>
        <td>{eligible ? <span className="a02-plan"><strong>{user.plan || 'Free'}</strong><small>{(user.walletBalance ?? 0).toLocaleString('vi-VN')} ₫</small></span> : <span className="a02-muted">Không áp dụng</span>}</td>
        <td>{user.hskLevel || '—'}</td><td className="a02-date">{user.joinedAt}</td>
        <td className="a02-row-actions"><button type="button" aria-label={`Xem ${user.name}`} onClick={() => onSelectUser(user)}><Eye size={16} /></button><button type="button" aria-label={`Sửa ${user.name}`} onClick={() => onEditUser(user)}><Pencil size={16} /></button><button type="button" className={locked ? '' : 'a02-danger'} aria-label={`${locked ? 'Kích hoạt lại' : 'Vô hiệu hóa'} ${user.name}`} disabled={isProtectedAdmin(user)} onClick={() => onLockUnlockUser(user)}>{locked ? <LockKeyholeOpen size={16} /> : <LockKeyhole size={16} />}</button></td>
      </tr>;
    })}</tbody></table></div>
    <div className="a02-mobile-list">{users.map(user => {
      const role = (user.roles?.[0] || user.role || 'STUDENT').toUpperCase();
      const locked = user.status === 'LOCKED' || user.status === 'INACTIVE';
      return <article className="a02-mobile-row" key={user.id}><div className="a02-mobile-top"><button type="button" className="a02-person" onClick={() => onSelectUser(user)}><span className="a02-avatar">{user.name.trim().slice(0, 2).toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></button><div className="a02-mobile-menu"><button type="button" aria-label={`Thao tác với ${user.name}`} aria-expanded={openMenuId === user.id} onClick={() => setOpenMenuId(openMenuId === user.id ? null : user.id)}><MoreHorizontal size={19} /></button>{openMenuId === user.id && <div className="a02-mobile-popover"><button type="button" onClick={() => { setOpenMenuId(null); onSelectUser(user); }}>Xem</button><button type="button" onClick={() => { setOpenMenuId(null); onEditUser(user); }}>Sửa</button><button type="button" className={locked ? '' : 'a02-danger'} disabled={isProtectedAdmin(user)} onClick={() => { setOpenMenuId(null); onLockUnlockUser(user); }}>{locked ? 'Kích hoạt lại' : 'Vô hiệu hóa'}</button></div>}</div></div><div className="a02-mobile-meta"><span>{roleLabel[role] || role}</span><span className={`a02-status a02-status--${user.status.toLowerCase()}`}>{statusLabel[user.status] || user.status}</span><span>{user.hskLevel || '—'}</span><span>{user.joinedAt}</span></div>{canUseWallet(user) && <div className="a02-mobile-plan">{user.plan || 'Free'} · {(user.walletBalance ?? 0).toLocaleString('vi-VN')} ₫</div>}</article>;
    })}</div>
  </div>;
}
