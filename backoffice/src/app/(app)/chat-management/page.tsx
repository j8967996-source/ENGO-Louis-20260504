"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

interface ChatUser {
  line_user_id: string;
  display_name: string | null;
  status: "ai" | "human";
  tokens_used: number;
  switched_at: string;
  created_at: string;
  last_message?: string;
  last_message_at?: string;
  last_role?: string;
}

export default function ChatManagementPage() {
  const supabase = createClient();
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    // 取得所有有訊息紀錄的用戶（最近 7 天內有訊息的）
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    // 1. 取得最近 7 天有訊息的 user IDs + 最後一則訊息
    const { data: recentMessages } = await supabase
      .from("messages")
      .select("line_user_id, content, role, created_at")
      .gte("created_at", sevenDaysAgo)
      .order("created_at", { ascending: false });

    if (!recentMessages || recentMessages.length === 0) {
      setUsers([]);
      setLoading(false);
      return;
    }

    // 整理：每個用戶只取最後一則訊息
    const lastMessageMap = new Map<string, { content: string; role: string; created_at: string }>();
    for (const msg of recentMessages) {
      if (!lastMessageMap.has(msg.line_user_id)) {
        lastMessageMap.set(msg.line_user_id, {
          content: msg.content,
          role: msg.role,
          created_at: msg.created_at,
        });
      }
    }

    const userIds = Array.from(lastMessageMap.keys());

    // 2. 取得這些用戶的狀態
    const { data: statuses } = await supabase
      .from("user_status")
      .select("*")
      .in("line_user_id", userIds);

    const statusMap = new Map<string, any>();
    if (statuses) {
      for (const s of statuses) {
        statusMap.set(s.line_user_id, s);
      }
    }

    // 3. 合併資料
    const merged: ChatUser[] = userIds.map((uid) => {
      const status = statusMap.get(uid);
      const lastMsg = lastMessageMap.get(uid)!;
      return {
        line_user_id: uid,
        display_name: status?.display_name || null,
        status: status?.status || "ai",
        tokens_used: status?.tokens_used || 0,
        switched_at: status?.switched_at || "",
        created_at: status?.created_at || "",
        last_message: lastMsg.content,
        last_message_at: lastMsg.created_at,
        last_role: lastMsg.role,
      };
    });

    // 排序：真人模式置頂，再按最後訊息時間降序
    merged.sort((a, b) => {
      if (a.status === "human" && b.status !== "human") return -1;
      if (a.status !== "human" && b.status === "human") return 1;
      const timeA = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
      const timeB = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
      return timeB - timeA;
    });

    setUsers(merged);
    setLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchUsers();
    // 每 15 秒自動更新
    const interval = setInterval(fetchUsers, 15000);
    return () => clearInterval(interval);
  }, [fetchUsers]);

  async function toggleStatus(user: ChatUser) {
    setTogglingId(user.line_user_id);
    const newStatus = user.status === "human" ? "ai" : "human";

    const { error } = await supabase
      .from("user_status")
      .upsert({
        line_user_id: user.line_user_id,
        status: newStatus,
        switched_at: new Date().toISOString(),
      });

    if (error) {
      toast.error(error.message);
    } else {
      toast.success(newStatus === "human" ? "已切換為真人模式" : "已切回 AI 模式");
      fetchUsers();
    }
    setTogglingId(null);
  }

  function formatTime(dateStr: string | undefined) {
    if (!dateStr) return "-";
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffMin < 1) return "剛剛";
    if (diffMin < 60) return `${diffMin} 分鐘前`;
    if (diffHour < 24) return `${diffHour} 小時前`;
    if (diffDay < 7) return `${diffDay} 天前`;
    return date.toLocaleDateString("zh-TW");
  }

  function truncate(str: string | undefined, len: number) {
    if (!str) return "-";
    return str.length > len ? str.slice(0, len) + "..." : str;
  }

  const humanCount = users.filter((u) => u.status === "human").length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[#111827]">Chat Management</h1>
          <p className="text-xs text-[#6b7280]">管理客人對話狀態，一鍵切換 AI / 真人模式（顯示最近 7 天有對話的客人）</p>
        </div>
        <div className="flex items-center gap-3">
          {humanCount > 0 && (
            <Badge variant="destructive" className="text-xs">
              {humanCount} 位等待真人回覆
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={() => { setLoading(true); fetchUsers(); }}>
            重新整理
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[80px]">狀態</TableHead>
              <TableHead>客人</TableHead>
              <TableHead>最後訊息</TableHead>
              <TableHead className="w-[100px]">時間</TableHead>
              <TableHead className="w-[100px]">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  最近 7 天沒有對話紀錄
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow
                  key={user.line_user_id}
                  className={user.status === "human" ? "bg-red-50/50" : ""}
                >
                  <TableCell>
                    <Badge
                      variant={user.status === "human" ? "destructive" : "default"}
                      className="text-xs"
                    >
                      {user.status === "human" ? "🔴 真人" : "🟢 AI"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">
                      {user.display_name || user.line_user_id.slice(0, 10) + "..."}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#9ca3af]">
                        {user.last_role === "assistant" ? "Bot:" : "客人:"}
                      </span>
                      <span className="text-sm text-[#374151]">
                        {truncate(user.last_message, 40)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-[#6b7280]">
                      {formatTime(user.last_message_at)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant={user.status === "human" ? "default" : "outline"}
                      disabled={togglingId === user.line_user_id}
                      onClick={() => toggleStatus(user)}
                      className="text-xs"
                    >
                      {togglingId === user.line_user_id
                        ? "..."
                        : user.status === "human"
                          ? "切回 AI"
                          : "切真人"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
