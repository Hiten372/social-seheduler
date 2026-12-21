import { useEffect, useState } from "react";
import { PLATFORMS } from "../assets/assets";
import { PlusIcon } from "lucide-react";
import AccountList from "../components/AccountList.tsx";
import PlatformPickerModal from "../components/PlatformPickerModal.tsx";
import toast from "react-hot-toast";
import api from "../api/axios.ts";

const Accounts = () => {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [showPlatformPicker, setShowPlatformPicker] = useState(false);
  const [selection, setSelection] = useState<{
    ticket: string; platform: string; choices: { id: string; handle: string }[];
  } | null>(null);
  const fetchAccounts = async (connected?: string | null) => {
    try {
      const { data } = await api.get("/api/accounts");
      setAccounts(data);
      if (connected && data.some((a: any) => a.platform === connected && a.status === "connected")) {
        toast.success((PLATFORMS.find(p => p.id === connected)?.name || "Account") + " connected!");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to load accounts");
    }
  };
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    window.history.replaceState({}, document.title, window.location.pathname);
    const ticket = params.get("choose");
    if (ticket) {
      api.get("/api/oauth/choices/" + encodeURIComponent(ticket))
        .then(({ data }) => setSelection({ ...data, ticket }))
        .catch(() => toast.error("Account selection expired. Connect again."));
    }
    const error = params.get("error");
    const platform = params.get("zernio") || params.get("connected");
    if (error) {
      toast.error(error === "no_facebook" ? "No usable Facebook Page found. Reconnect with a profile that manages a Page and grant Page access." : "Connection failed. Please try again.");
      fetchAccounts();
    } else if (platform === "instagram") {
      api.post("/api/oauth/" + platform + "/sync", { connectionId: params.get("connectionId"), accountId: params.get("accountId") })
        .then(() => fetchAccounts(platform))
        .catch(err => {
          toast.error(err.response?.data?.message || "Could not sync with Zernio.");
          fetchAccounts();
        });
    } else {
      fetchAccounts(platform);
    }
  }, []);
  const selectAccount = async (id: string) => {
    if (!selection) return;
    const { ticket, platform } = selection;
    setSelection(null);
    try {
      await api.post("/api/oauth/choices/" + encodeURIComponent(ticket), { id });
      await fetchAccounts(platform);
    } catch {
      toast.error("Could not save your choice. Please connect again.");
    }
  };
  const handleConnect = async (platformId: string) => {
    setConnecting(platformId);
    try {
      const { data } = await api.get(`/api/oauth/${platformId}/url`);
      window.location.href = data.url;
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          `Failed to connect ${platformId}`,
      );
      setConnecting(null);
    }
  };
  const handleDisconnect = async (accountId: string) => {
    try {
      await api.delete(`/api/accounts/${accountId}`);
      toast.success("Account disconnected");
      await fetchAccounts();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          `Failed to disconnect account`,
      );
    }
  };
  const connectedIds = accounts.filter(a => a.status === "connected").map(a => a.platform);
  return (
    <div className="space-y-8 max-w-4xl">
      {/*Header*/}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm ">
        <div>
          <h2 className="text-xl text-slate-900">Connected Accounts</h2>
          <p className="text-slate-500 text-sm  mt-0.5">
            {connectedIds.length} of {PLATFORMS.length} platforms connected
          </p>
        </div>
        <button
          onClick={() => setShowPlatformPicker(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-full font-medium transition-all w-full sm:w-auto justify-center"
        >
          <PlusIcon className="size-4" />
          Connect Account
        </button>
      </div>
      {selection && (
        <div className="rounded-xl border bg-white p-5 space-y-3">
          <h3 className="font-medium">Choose the Facebook Page for publishing</h3>
          {selection.choices.map(choice => (
            <button key={choice.id} onClick={() => selectAccount(choice.id)}
              className="block w-full wrap-anywhere text-left rounded-lg border p-3 hover:bg-red-50">
              {choice.handle} <span className="text-xs text-slate-500">{choice.id}</span>
            </button>
          ))}
          <button onClick={() => setSelection(null)}>Cancel</button>
        </div>
      )}
      {/*platform picker modal*/}
      {showPlatformPicker && (
        <PlatformPickerModal
          connectedIds={connectedIds}
          connecting={connecting}
          onClose={() => setShowPlatformPicker(false)}
          onConnect={handleConnect}
        />
      )}
      {/*Accounts list*/}
      <AccountList accounts={accounts} onDisconnect={handleDisconnect} />
    </div>
  );
};

export default Accounts;
