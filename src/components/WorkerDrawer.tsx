import React from 'react';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { WorkerProfile, TaskSkillRequirement, ProductionTask, DataSnapshot } from '../domain/types';
import { diagnoseWorkerForTask } from '../metrics/calculations';
import { formatSnapshotTime } from '../domain/time';
import { RadarChart, RadarAxis } from './RadarChart';
import { AiAnalysisPanel } from './AiAnalysisPanel';
import { X, User, FileQuestion, ShieldCheck } from 'lucide-react';
import { getStatusColor } from '../theme/tokens';

interface WorkerSkillProfileContentProps {
  worker: WorkerProfile;
  task?: ProductionTask;
  requirement?: TaskSkillRequirement;
  snapshot: DataSnapshot;
  showIndustryGpt?: boolean;
  showDiagnosisSummary?: boolean;
}

export const WorkerSkillProfileContent: React.FC<WorkerSkillProfileContentProps> = ({
  worker,
  task,
  requirement,
  snapshot,
  showIndustryGpt = true,
  showDiagnosisSummary = true
}) => {
  const { lang, t } = useI18n();
  const { theme } = useTheme();
  const isJa = lang === 'ja-JP';

  const diagnosis = diagnoseWorkerForTask(worker, requirement, snapshot.snapshotTimeJst);
  const statusColor = getStatusColor(diagnosis.overallStatus, theme);

  const standardSkills = [
    { code: 'SK-MEC-01', zh: '机械装配', ja: '機械組立' },
    { code: 'SK-ELE-01', zh: '电气配线', ja: '電気配線' },
    { code: 'SK-PIP-01', zh: '配管连接', ja: '配管接続' },
    { code: 'SK-TST-01', zh: '通电确认', ja: '通電確認' },
    { code: 'SK-SYS-01', zh: '系统调整', ja: 'システム調整' },
    { code: 'SK-QC-01', zh: '作业检验', ja: '作業検査' }
  ];

  const radarAxes: RadarAxis[] = standardSkills.map(sk => {
    const held = worker.skills?.find(s => s.skillCode === sk.code);
    const req = requirement?.requiredSkills.find(r => r.skillCode === sk.code);
    return {
      key: sk.code,
      name: isJa ? sk.ja : sk.zh,
      actual: held ? held.level : null,
      required: req ? req.minimumLevel : 0,
      max: 5
    };
  });

  // Skill check summary counts
  const reqSkillTotal = diagnosis.skillRows.length;
  const metSkillCount = diagnosis.skillRows.filter(r => r.isMet).length;
  const gapSkillCount = diagnosis.skillRows.filter(r => r.actualLevel !== null && !r.isMet).length;
  const missingSkillCount = diagnosis.skillRows.filter(r => r.actualLevel === null).length;

  const certTotal = diagnosis.certRows.length;
  const validCertCount = diagnosis.certRows.filter(c => c.hasCert && c.isValid).length;
  const expiredCertCount = diagnosis.certRows.filter(c => c.hasCert && !c.isValid).length;
  const missingCertCount = diagnosis.certRows.filter(c => !c.hasCert).length;

  const workerEvidenceItems = [
    {
      id: worker.workerId,
      label: `${isJa ? worker.nameJa : worker.nameZh} · ${isJa ? 'スキル照合記録' : '技能匹配记录'}`,
      kind: 'WORKER' as const,
      taskId: task?.taskId
    },
    ...(task
      ? [{
          id: task.taskId,
          label: `${task.taskId} · ${isJa ? task.processJa : task.processZh}`,
          kind: 'TASK' as const
        }]
      : [])
  ];

  const aiScopeSummary = [
    { label: isJa ? '対象作業者' : '核查人员', value: `${isJa ? worker.nameJa : worker.nameZh} (${worker.workerId})` },
    { label: isJa ? '照合タスク' : '核查任务', value: task ? `${task.taskId} · ${isJa ? task.processJa : task.processZh}` : '—' },
    { label: isJa ? 'データ基準' : '数据时点', value: formatSnapshotTime(snapshot.snapshotTimeJst, lang, 'full') },
    { label: isJa ? '必須スキル' : '必需技能', value: `${metSkillCount}/${reqSkillTotal} (${isJa ? '差異' : '差距'} ${gapSkillCount} / ${isJa ? '欠損' : '待补'} ${missingSkillCount})` },
    { label: isJa ? '必須資格' : '必需资格', value: `${validCertCount}/${certTotal} (${isJa ? '期限切' : '失效'} ${expiredCertCount} / ${isJa ? '欠損' : '待补'} ${missingCertCount})` },
    { label: isJa ? '適合結論' : '匹配结论', value: t(diagnosis.overallStatus as any) }
  ];

  const aiStructuredSections = {
    currentSituation: isJa ? diagnosis.summaryJa : diagnosis.summaryZh,
    basis: isJa
      ? `必須スキル ${reqSkillTotal} 項目（充足 ${metSkillCount}、差異 ${gapSkillCount}、記録欠損 ${missingSkillCount}）、必須資格 ${certTotal} 項目（有効 ${validCertCount}、期限切れ ${expiredCertCount}、記録欠損 ${missingCertCount}）。`
      : `必需技能 ${reqSkillTotal} 项（满足 ${metSkillCount}、确认差距 ${gapSkillCount}、缺少记录 ${missingSkillCount}），必需资格 ${certTotal} 项（有效 ${validCertCount}、已失效 ${expiredCertCount}、缺少记录 ${missingCertCount}）。`,
    toCheck: diagnosis.overallStatus === 'GAP_DETECTED'
      ? (isJa ? '差異が確認されたスキル項目または期限切れ資格について現場管理者にて確認してください。' : '建议核查已确认差距的技能项或已失效资格的有效记录。')
      : diagnosis.overallStatus === 'DATA_PENDING'
      ? (isJa ? '未登録のスキル・資格記録またはタスク要件基準を補完した上で再照合してください。' : '建议补充缺失的技能/资格档案或任务基准后再行核查。')
      : (isJa ? '現在のタスク要件に対するスキル・資格根拠はすべて揃っています。' : '当前任务必需技能与资格均有有效依据，无待补项。')
  };

  return (
    <>
      {/* C. Diagnosis Conclusion Card */}
      {showDiagnosisSummary && (
        <div data-testid="worker-diagnosis-summary" className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[15px] text-[var(--text-primary)]">{t('k13bTitle')}</span>
            <span
              className="whitespace-nowrap rounded px-2.5 py-0.5 text-sm font-bold"
              style={{ color: statusColor, backgroundColor: `${statusColor}20`, border: `1px solid ${statusColor}` }}
            >
              {t(diagnosis.overallStatus as any)}
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {isJa ? diagnosis.summaryJa : diagnosis.summaryZh}
          </p>
          {/* D. Skill Check Summary */}
          {reqSkillTotal > 0 && (
            <div className="grid grid-cols-4 gap-2 pt-1.5 border-t border-[var(--border-subtle)] text-center text-xs">
              <div>
                <div className="text-[var(--text-muted)]">{isJa ? '必須スキル' : '必需技能'}</div>
                <div className="font-mono font-bold text-[var(--text-primary)]">{reqSkillTotal}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">{isJa ? '充足' : '满足'}</div>
                <div className="font-mono font-bold text-[var(--accent-completed-text)]">{metSkillCount}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">{isJa ? '差異' : '差距'}</div>
                <div className="font-mono font-bold text-[var(--accent-exception-text)]">{gapSkillCount}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">{isJa ? '記録欠損' : '待补'}</div>
                <div className="font-mono font-bold text-[var(--text-muted)]">{missingSkillCount}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Missing Profile Warning */}
      {worker.hasMissingProfile && (
        <div className="flex items-start space-x-2.5 rounded border border-[var(--border-strong)] bg-[var(--bg-page)] p-3.5 text-sm text-[var(--text-secondary)]">
          <FileQuestion className="h-5 w-5 text-[var(--text-muted)] shrink-0 mt-0.5" />
          <p>{t('noProfileWarning')}</p>
        </div>
      )}

      {/* E. Qualification Verification Table */}
      <div data-testid="worker-cert-section" className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5">
        <div className="flex items-center space-x-1.5 text-[15px] font-bold text-[var(--accent-working-text)] mb-2.5">
          <ShieldCheck className="h-4 w-4" />
          <span>{t('certComparison')}</span>
        </div>
        {diagnosis.certRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-[var(--text-muted)]">
                  <th className="pb-1.5 font-medium">{t('certName')}</th>
                  <th className="pb-1.5 font-medium">{t('validUntil')}</th>
                  <th className="pb-1.5 font-medium">{t('certStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {diagnosis.certRows.map(row => (
                  <tr key={row.certCode}>
                    <td className="py-2 font-medium text-[var(--text-primary)]">
                      <div>{isJa ? row.certNameJa : row.certNameZh}</div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">{row.certCode}</div>
                    </td>
                    <td className="py-2 font-mono text-[var(--text-secondary)]">
                      {row.validUntil ? row.validUntil.replace(/-/g, '/') : '—'}
                    </td>
                    <td className={`py-2 font-semibold ${
                      !row.hasCert
                        ? 'text-[var(--text-muted)]'
                        : row.isValid
                        ? 'text-[var(--accent-completed-text)]'
                        : 'text-[var(--accent-exception-text)]'
                    }`}>
                      {isJa ? row.gapReasonJa : row.gapReasonZh}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : worker.qualifications.length > 0 ? (
          <div className="space-y-1.5 text-xs">
            <div className="text-[var(--text-muted)]">
              {!requirement
                ? (isJa ? '対象タスクの資格基準が未取得のため、作業者保有資格のみ表示しています。' : '当前任务尚未取得资格基准，以下展示人员已有资格记录：')
                : (isJa ? '対象タスクに必須資格要件はありません。保有資格：' : '人员已有资格记录：')}
            </div>
            {worker.qualifications.map(q => (
              <div key={q.certCode} className="flex items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                <span className="font-medium text-[var(--text-primary)]">{isJa ? q.certNameJa : q.certNameZh} ({q.certCode})</span>
                <span className="font-mono text-[var(--text-muted)]">{q.validUntil.replace(/-/g, '/')}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--text-muted)]">
            {isJa ? '資格記録が未登録です（データ補完待ち）。' : '暂无资格记录（待补数据）。'}
          </p>
        )}
      </div>

      {/* F. Radar Chart */}
      {!worker.hasMissingProfile && (
        <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 flex flex-col">
          <div className="w-full text-[15px] font-bold text-[var(--accent-working-text)] mb-1">
            {t('skillMatrix')}
          </div>
          <RadarChart axes={radarAxes} size={212} />
        </div>
      )}

      {/* G. Item-by-Item Skill Requirements Comparison Table */}
      <div className="rounded border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5">
        <div className="text-[15px] font-bold text-[var(--accent-working-text)] mb-2.5">
          {t('skillComparison')}
        </div>
        {diagnosis.skillRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-[var(--text-muted)]">
                  <th className="pb-1.5 font-medium">{t('skillName')}</th>
                  <th className="pb-1.5 font-medium">{t('requiredLevel')}</th>
                  <th className="pb-1.5 font-medium">{t('actualLevel')}</th>
                  <th className="pb-1.5 font-medium">{t('gapReason')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {diagnosis.skillRows.map(row => (
                  <tr key={row.skillCode}>
                    <td className="py-2 font-medium text-[var(--text-primary)]">{isJa ? row.skillNameJa : row.skillNameZh}</td>
                    <td className="py-2 font-mono text-[var(--accent-completed-text)]">Lv.{row.requiredLevel}</td>
                    <td className="py-2 font-mono text-[var(--accent-working-text)]">
                      {row.actualLevel !== null ? `Lv.${row.actualLevel}` : t('MISSING_DATA')}
                    </td>
                    <td className={`py-2 text-xs font-medium ${
                      row.actualLevel === null
                        ? 'text-[var(--text-muted)]'
                        : row.isMet
                        ? 'text-[var(--accent-completed-text)]'
                        : 'text-[var(--accent-exception-text)]'
                    }`}>
                      {isJa ? row.gapReasonJa : row.gapReasonZh}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : worker.hasMissingProfile ? (
          <p className="text-sm text-[var(--text-secondary)] py-2">
            {isJa
              ? '作業者のスキルプロフィールが未登録のため、項目別のスキル照合を行えません。'
              : '因作业人员技能档案缺失，暂无法进行逐项技能比对。'}
          </p>
        ) : (
          <p className="text-sm text-[var(--text-secondary)] py-2">
            {isJa
              ? '対象タスクのスキル・資格基準が未取得のため、適合判定を完了できません。'
              : '当前任务尚未取得技能及资格基准，暂时无法完成匹配判断。'}
          </p>
        )}
      </div>

      {/* H. IndustryGPT Explanation Section (manual trigger only) */}
      {showIndustryGpt && (
        <AiAnalysisPanel
          targetKpi="K13b"
          objectId={worker.workerId}
          scopeKey={`WORKER::${worker.workerId}::${task?.taskId || 'NO_TASK'}`}
          snapshotTimeJst={snapshot.snapshotTimeJst}
          evidenceIds={workerEvidenceItems.map(i => i.id)}
          evidenceItems={workerEvidenceItems}
          scopeSummary={aiScopeSummary}
          structuredSections={aiStructuredSections}
          summaryContext={aiStructuredSections.currentSituation}
        />
      )}
    </>
  );
};

interface WorkerDrawerProps {
  worker: WorkerProfile;
  task?: ProductionTask;
  requirement?: TaskSkillRequirement;
  snapshot: DataSnapshot;
  onClose: () => void;
}

export const WorkerDrawer: React.FC<WorkerDrawerProps> = ({
  worker,
  task,
  requirement,
  snapshot,
  onClose
}) => {
  const { lang, t } = useI18n();
  const isJa = lang === 'ja-JP';

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl select-none text-sm text-[var(--text-secondary)]">
      {/* Header */}
      <div className="flex h-16 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5">
        <div className="flex items-center space-x-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-working-bg)] text-[var(--accent-working-text)]">
            <User className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">{isJa ? worker.nameJa : worker.nameZh}</h3>
            <span className="font-mono text-[13px] text-[var(--text-muted)]">{worker.workerId} | {isJa ? worker.orgJa : worker.orgZh}</span>
          </div>
        </div>
        <button onClick={onClose} className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <WorkerSkillProfileContent
          worker={worker}
          task={task}
          requirement={requirement}
          snapshot={snapshot}
        />
      </div>

      {/* Footer */}
      <div className="flex justify-end border-t border-[var(--border-default)] bg-[var(--bg-subtle)] p-3.5">
        <button
          onClick={onClose}
          className="inline-flex min-h-[36px] items-center justify-center whitespace-nowrap rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-2 text-[15px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
        >
          {t('close')}
        </button>
      </div>
    </div>
  );
};
