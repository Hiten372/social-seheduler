import {
  ActivityIcon,
  CircleCheckIcon,
  ClockIcon,
  SendIcon,
  Share2Icon,
  TrendingUpIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import api from "../api/axios";

const Dashboard = () => {
  const [stats, setStats] = useState({
    scheduled: 0,
    published: 0,
    connectedAccounts: 0,
  });
  const [activities, setActivities] = useState<any[]>([]);
  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const results = await Promise.allSettled([
          api.get("/api/posts"),
          api.get("/api/accounts"),
          api.get("/api/activity"),
        ]);

        const [postsResult, accountsResult, activityResult] = results;

        if (postsResult.status === "fulfilled") {
          const posts = postsResult.value.data;

          setStats((prev) => ({
            ...prev,
            scheduled: posts.filter((p: any) => p.status === "scheduled")
              .length,
            published: posts.filter((p: any) => p.status === "published")
              .length,
          }));
        } else {
          console.error("Posts API Error:", postsResult.reason);
        }

        if (accountsResult.status === "fulfilled") {
          const accounts = accountsResult.value.data;

          setStats((prev) => ({
            ...prev,
            connectedAccounts: accounts.filter(
              (a: any) => a.status === "connected",
            ).length,
          }));
        } else {
          console.error("Accounts API Error:", accountsResult.reason);
        }

        if (activityResult.status === "fulfilled") {
          setActivities(activityResult.value.data);
        } else {
          console.error("Activity API Error:", activityResult.reason);
        }
      } catch (error) {
        console.error("Dashboard Error:", error);
      }
    };

    fetchDashboardData();
  }, []);

  const statCards = [
    {
      label: "Scheduled Posts",
      value: stats.scheduled,
      icon: ClockIcon,
      trend: "Currently scheduled",
    },
    {
      label: "Published Posts",
      value: stats.published,
      icon: CircleCheckIcon,
      trend: "All time",
    },
    {
      label: "Connected Accounts",
      value: stats.connectedAccounts,
      icon: Share2Icon,
      trend: "Active",
    },
  ];

  return (
    <div className="space-y-8">
      {/*welcome bar*/}
      <div>
        <h2 className="text-2xl text-slate-900">Hello!</h2>
        <p className="text-slate-500">
          Here's what's happening with your social media today.
        </p>
      </div>
      {/*Stat cards*/}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-white hover:bg-red-50 relative border border-slate-200 rounded-2xl p-3 sm:p-5 hover:border-red-200 transition-all"
          >
            <div className="flex items-center flex-wrap gap-1 justify-between mb-3">
              <div className="text-3xl font-medium text-slate-800 tabular-nums">
                {card.value}
              </div>
              <div className="text-xs text-red-500 flex items-center gap-1">
                <TrendingUpIcon className="size-4" />
                {card.trend}
              </div>
            </div>
            <p className="text-sm text-slate-500 mt-1">{card.label}</p>
          </div>
        ))}
      </div>
      {/*activity feed*/}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-slate-200">
          <h2 className="text-sm  text-slate-900">Recent Activity</h2>
          <span className="text-sm text-slate-900">
            {activities.length} events
          </span>
        </div>
        {activities.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6">
            <div className="size-12 bg-slate-100 rounded-xl flex items-center justify-center mb-3">
              <ActivityIcon className="size-6 text-slate-400" />
            </div>
            <p className=" text-slate-500">No recent activity yet</p>
            <p className="text-sm text-slate-400 mt-1">
              Connect accounts and schedule posts to see events here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {activities.map((activity) => (
              <div
                key={activity._id}
                className="flex items-start gap-3 px-4 sm:px-6 py-4 hover:bg-slate-50/50 transition-colors"
              >
                <div className="size-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 bg-zinc-100 text-zinc-600">
                  <SendIcon className="size-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap justify-between mb-1 gap-2">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        activity.actionType === "POST_FAILED"
                          ? "bg-red-50 text-red-600"
                          : activity.actionType === "POST_PUBLISHED"
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-blue-50 text-blue-600"
                      }`}
                    >
                      {activity.actionType === "POST_FAILED"
                        ? "Failed"
                        : activity.actionType === "POST_PUBLISHED"
                          ? "Published"
                          : "AI Reply"}
                    </span>
                    <span className="text-xs text-slate-400 shrink-0">
                      {new Date(activity.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="wrap-anywhere text-sm text-slate-600">
                    {activity.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
