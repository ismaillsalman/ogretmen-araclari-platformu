import React from 'react';
import { EokulImportTab } from '../uygulama1/components/EokulImportTab';
import { useExamStore } from '../uygulama1/store/useExamStore';

interface RosterEokulBridgeProps {
  targetLabel: string;
  onClearClassStudents: () => Promise<void>;
}

export const RosterEokulBridge: React.FC<RosterEokulBridgeProps> = ({
  targetLabel,
  onClearClassStudents,
}) => {
  const examStore = useExamStore();

  if (!examStore.activeSession) {
    return null;
  }

  return (
    <EokulImportTab
      initialFormat={examStore.activeSession.uploadFormat}
      targetLabel={targetLabel}
      onSaveToClass={examStore.importEokulGridStudents}
      onClearClassStudents={onClearClassStudents}
    />
  );
};
