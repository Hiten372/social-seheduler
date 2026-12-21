import {
  AlertCircleIcon,
  CheckCircleIcon,
  PlusIcon,
  UnplugIcon,
} from "lucide-react";
import { PLATFORMS } from "../assets/assets";
interface AccountListProps {
  accounts: any[];
  onDisconnect: (accountId: string) => Promise<void>;
}

const AccountList = ({ accounts, onDisconnect }: AccountListProps) => {
  const handleDisconnect = async (accountId: string) => {
    const confirm = window.confirm(
      "Are you sure you want to disconnect this account?",
    );
    if (!confirm) return;
    await onDisconnect(accountId);
  };
  if (accounts.length === 0) {
    return (
      <div
        className="bg-white rounded-2xl border-2 border-dashed text-center
      border-slate-200 flex flex-col items-center justify-center py-20 px-6"
      >
        <div className="size-14 bg-slate-50 rounded-2xl flex items-center justify-center mb-4 border-slate-100">
          <PlusIcon className="size-6 text-slate-500 opacity-50" />
        </div>
        <p className="text-lg text-slate-700">No accounts connected yet</p>
        <p className="text-sm text-slate-400 mt-1 max-w-xs text-center">
          Connect your first social platform to start scheduling and automating
          your content.
        </p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {accounts.map((account, index) => {
        const meta = PLATFORMS.find((p) => p.id === account.platform);
        if (!meta) return null;
        return (
          <div
            key={index}
            className="group bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 hover:border-slate-300 transition-all"
          >
            <div className="row-span-2 size-11 bg-slate-50 rounded-xl flex items-center justify-center shrink-0">
              <meta.icon className="size-6 text-slate-500" />
            </div>
            <div className="min-w-0">
              <div title={account.handle} className="text-slate-900 wrap-anywhere">{account.handle}</div>
              <div className="text-sm text-slate-500 mt-0.5">{meta.name}</div>
            </div>
            <div className="col-start-2 row-start-2 flex items-center gap-1.5">
              {account.status === "connected" ? (
                <>
                  <CheckCircleIcon className="size-4 text-emerald-500" />
                  <span className="text-xs text-emerald-600">Connected</span>
                </>
              ) : (
                <>
                  <AlertCircleIcon className="size-4 text-amber-500" />
                  <span className="text-xs text-amber-600">Disconnected</span>
                </>
              )}
            </div>
            <button
              onClick={() => handleDisconnect(account._id)}
              title="Disconnect account"
              className="col-start-3 row-start-1 row-span-2 p-3 rounded-lg text-slate-500 hover:bg-red-50 group-hover:text-red-500 transition-all"
            >
              <UnplugIcon className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
export default AccountList;
