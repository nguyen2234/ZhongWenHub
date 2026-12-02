import React, { useState } from 'react';
import { AlertCircle, CalendarCheck } from 'lucide-react';
import { Modal } from '../../../../design-system';
import type { TeacherDetail, TeacherListItem, TeacherTeachingStatus } from '../types/teacher.types';

export interface ChangeTeachingStatusModalProps {
  isOpen: boolean;
  teacher: TeacherListItem | TeacherDetail | null;
  onClose: () => void;
  onConfirm: (teacherId: string, newStatus: TeacherTeachingStatus) => void;
}

interface StatusFormProps {
  teacher: TeacherListItem | TeacherDetail;
  onClose: () => void;
  onConfirm: (teacherId: string, newStatus: TeacherTeachingStatus) => void;
}

const ChangeTeachingStatusForm: React.FC<StatusFormProps> = ({
  teacher,
  onClose,
  onConfirm,
}) => {
  const [selectedStatus, setSelectedStatus] = useState<TeacherTeachingStatus>(
    teacher.teachingStatus
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(teacher.id, selectedStatus);
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="a04-status-form">
      <div className="a04-status-person">
        <span className="a04-avatar"><CalendarCheck size={17} /></span>
        <div><strong>{teacher.name}</strong><small>{teacher.email} · {teacher.classCount} lớp đang phụ trách</small></div>
      </div>
      <fieldset className="a04-status-options">
        <legend>Trạng thái giảng dạy</legend>
        {([
          ['ACTIVE', 'Đang giảng dạy', 'Có thể nhận lớp và phụ trách học viên.'],
          ['ON_LEAVE', 'Tạm nghỉ', 'Tạm ngưng nhận lớp mới, giữ hồ sơ công tác.'],
          ['INACTIVE', 'Ngừng giảng dạy', 'Kết thúc nhiệm vụ giảng dạy.'],
        ] as const).map(([value, label, description]) => (
          <label key={value} className={`a04-status-option ${selectedStatus === value ? 'is-selected' : ''}`}>
            <input type="radio" name="teachingStatus" value={value} checked={selectedStatus === value} onChange={() => setSelectedStatus(value)} />
            <span><strong>{label}</strong><small>{description}</small></span>
          </label>
        ))}
      </fieldset>
      {selectedStatus === 'INACTIVE' && <div className="a04-status-warning"><AlertCircle size={17} /><span>Các lớp hiện tại ({teacher.classCount} lớp) cần được bàn giao trong phân hệ Đào tạo.</span></div>}
      <div className="a04-form-actions"><button type="button" className="btn btn-secondary" onClick={onClose}>Hủy bỏ</button><button type="submit" className="btn btn-primary">Cập nhật trạng thái</button></div>
    </form>
  );
};

export const ChangeTeachingStatusModal: React.FC<ChangeTeachingStatusModalProps> = ({
  isOpen,
  teacher,
  onClose,
  onConfirm,
}) => {
  if (!isOpen || !teacher) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Cập nhật trạng thái giảng dạy">
      <ChangeTeachingStatusForm
        key={teacher.id}
        teacher={teacher}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    </Modal>
  );
};
