import React, { useState } from 'react';
import { QrCode, X, ShieldCheck, Smartphone, Wifi, CheckCircle2 } from 'lucide-react';
import { NodeRole } from '../types/kosh';
import { useKosh } from '../store/koshStore';

export const QrEnrollModal: React.FC = () => {
  const { qrEnrollMode, setQrEnrollMode, activeOrg, enrollDeviceViaQr } = useKosh();
  const [deviceName, setDeviceName] = useState('Mundra-Field-Pixel-09');
  const [role, setRole] = useState<NodeRole>('WORKER');

  if (!qrEnrollMode) return null;

  // Deterministic geometric SVG QR visual
  const pattern = [
    '1111111010110101111111',
    '1000001001101001000001',
    '1011101010010101011101',
    '1011101001101101011101',
    '1011101011010001011101',
    '1000001000101001000001',
    '1111111010101011111111',
    '0000000011010100000000',
    '1011011100101110101101',
    '0100100111010011010010',
    '1101101001101100110110',
    '0010010110010011001001',
    '1011101101011010111010',
    '0000000010110100100101',
    '1111111001001011011010',
    '1000001011100100100101',
    '1011101000111011011010',
    '1011101011000100100111',
    '1011101001110111011001',
    '1000001010001000100110',
    '1111111011010110110101',
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {qrEnrollMode === 'scan'
                ? 'Out-of-Band Device Enrollment (Scan QR)'
                : `Enroll New Edge Device · ${activeOrg.name}`}
            </h3>
          </div>
          <button
            onClick={() => setQrEnrollMode(null)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
          <div className="flex flex-col items-center">
            <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-sm">
              <svg viewBox="0 0 22 21" className="w-40 h-40">
                {pattern.map((row, y) =>
                  row.split('').map((cell, x) =>
                    cell === '1' ? (
                      <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#0F172A" />
                    ) : null,
                  ),
                )}
              </svg>
            </div>
            <div className="mt-2 text-[11px] font-mono text-slate-500 text-center">
              kosh://enroll?org={activeOrg.shortId}
              <br />
              Noise_IK · TTL 120s one-time token
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Exchanges root Ed25519 public key, local mDNS/BLE endpoints, and initial Auth TTL certificate with zero cloud identity provider.
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Target Device Hostname
              </label>
              <input
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Provisioned Topology Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as NodeRole)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="WORKER">WORKER (Edge Field Lease Node)</option>
                <option value="SUB-PRIMARY">SUB-PRIMARY (Fractal Depth-1 Hub)</option>
                <option value="REPLICA">REPLICA (Hot-Standby Backup)</option>
              </select>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1.5 rounded-md border border-emerald-200 dark:border-emerald-800">
              <Wifi className="w-3.5 h-3.5 shrink-0" />
              <span>mDNS + BLE L2CAP CoC auto-pairing ready</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800">
          <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
            <span>Zero-Trust Noise_IK Handshake</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setQrEnrollMode(null)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Close
            </button>
            <button
              onClick={() => enrollDeviceViaQr(deviceName || 'Edge-Device', role)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <Smartphone className="w-3.5 h-3.5" />
              <span>Simulate QR Handshake</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
