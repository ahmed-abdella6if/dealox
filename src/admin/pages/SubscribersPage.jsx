import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Mail, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { deleteSubscriber, listSubscribers } from '../api';
import { ConfirmDialog, PageHeader } from '../components/ui';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';

export default function SubscribersPage() {
  const { t, formatDate, formatNumber } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const subs = useQuery({ queryKey: ['admin-subscribers'], queryFn: listSubscribers });
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = subs.data ?? [];

  const exportCsv = () => {
    const rows = [['email', 'locale', 'channel', 'subscribed_at'], ...list.map((s) => [s.email, s.locale, s.channel, s.created_at])];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `dealox-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await deleteSubscriber(confirm.id);
      toast(t('admin.common.deleted'));
      setConfirm(null);
      qc.invalidateQueries({ queryKey: ['admin-subscribers'] });
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t('admin.subscribers.title')}
        subtitle={`${t('admin.subscribers.sub')} · ${formatNumber(list.length)}`}
        actions={
          list.length > 0 && (
            <button type="button" className="btn-outline" onClick={exportCsv}>
              <Download className="h-4 w-4" /> {t('admin.common.exportCsv')}
            </button>
          )
        }
      />
      {subs.isError ? (
        <ErrorState error={subs.error} onRetry={subs.refetch} />
      ) : subs.isLoading ? (
        <div className="skeleton h-64 rounded-2xl" />
      ) : list.length === 0 ? (
        <EmptyState icon={Mail} title={t('admin.subscribers.empty')} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-cream-100 text-xs uppercase tracking-wide text-ink-400">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('admin.subscribers.email')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('admin.subscribers.locale')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('admin.subscribers.date')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100/70">
              {list.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium text-ink-700" dir="ltr">
                    {s.email}
                  </td>
                  <td className="px-4 py-3 uppercase text-ink-500">{s.locale}</td>
                  <td className="px-4 py-3 text-ink-500">{formatDate(s.created_at)}</td>
                  <td className="px-4 py-3 text-end">
                    <button type="button" onClick={() => setConfirm(s)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-deal-50 hover:text-deal-600" aria-label={t('admin.common.delete')}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={!!confirm} title={t('admin.common.confirmDelete', { name: confirm?.email })} onConfirm={doDelete} onCancel={() => setConfirm(null)} busy={busy} />
    </>
  );
}
