import React from 'react';
import { History, ShieldCheck } from 'lucide-react';
import { AuditLog, UserProfile } from '../types';
import { TEATALK_USERS } from '../lib/constants';
import { Avatar, Pill } from './ui';

interface SettingsViewProps {
  currentUser: UserProfile;
  auditLogs: AuditLog[];
}

export const SettingsView: React.FC<SettingsViewProps> = ({ auditLogs }) => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#24120F] tracking-tight">
          Team &amp; Access Control
        </h1>
        <p className="text-sm text-stone-500 mt-0.5">
          Assigned roles, permission boundaries, and recent system audit activity.
        </p>
      </div>

      {/* Role Table */}
      <div className="bg-white rounded-2xl border border-[#EAE2D8] shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFE8DE] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#3D0603]" />
          <h2 className="text-sm font-bold text-[#24120F]">Configured Users &amp; Access Scope</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-stone-400 bg-[#FCF9F4] border-b border-[#EFE8DE]">
                <th className="py-2.5 px-5 font-semibold">User</th>
                <th className="py-2.5 px-4 font-semibold">Email</th>
                <th className="py-2.5 px-4 font-semibold">Role</th>
                <th className="py-2.5 px-5 font-semibold">Access Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE2]">
              {TEATALK_USERS.map((u) => (
                <tr key={u.email}>
                  <td className="py-3 px-5">
                    <div className="flex items-center gap-2.5">
                      <Avatar user={u} size="sm" />
                      <span className="text-xs font-semibold text-stone-800">{u.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-stone-600">{u.email}</td>
                  <td className="py-3 px-4">
                    <Pill
                      className={
                        u.role === 'director'
                          ? 'bg-[#FEF6E5] text-[#3D0603] border-[#F3D295]'
                          : 'bg-stone-100 text-stone-700 border-stone-200'
                      }
                    >
                      {u.title}
                    </Pill>
                  </td>
                  <td className="py-3 px-5 text-xs text-stone-600">{u.access_scope}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit History */}
      <div className="bg-white rounded-2xl border border-[#EAE2D8] shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFE8DE] flex items-center gap-2">
          <History className="w-4 h-4 text-stone-500" />
          <h2 className="text-sm font-bold text-[#24120F]">Recent Audit Activity</h2>
        </div>
        <div className="divide-y divide-[#F3ECE2] max-h-96 overflow-y-auto">
          {auditLogs.length === 0 ? (
            <p className="p-6 text-xs text-stone-400 text-center">No activity logged yet.</p>
          ) : (
            auditLogs.slice(0, 30).map((log) => (
              <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-4 text-xs">
                <div>
                  <span className="font-semibold text-stone-800">{log.actor_name}</span>{' '}
                  <span className="text-stone-600">{log.details}</span>
                </div>
                <span className="text-[11px] text-stone-400 shrink-0">
                  {new Date(log.created_at).toLocaleDateString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
