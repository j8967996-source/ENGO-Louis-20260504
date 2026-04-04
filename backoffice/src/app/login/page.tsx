"use client";

import { useState } from "react";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }

      window.location.href = "/";
    } catch (err) {
      console.error("Login error:", err);
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f3f4f6]">
      <div className="w-full max-w-[380px]">
        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#83ccbb] to-[#5bb5a2] shadow-lg shadow-[#83ccbb]/25">
            <span className="text-2xl font-bold text-white">H</span>
          </div>
          <h1 className="text-xl font-semibold text-[#111827]">
            El Nido Go
          </h1>
          <p className="mt-1 text-sm text-[#6b7280]">
            Sign in with your Acumatica credentials
          </p>
        </div>

        {/* Card */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-6 shadow-md shadow-black/[0.04]">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="username"
                className="block text-[13px] font-medium text-[#374151]"
              >
                Username
              </label>
              <input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
                className="w-full rounded-lg border border-[#e5e7eb] bg-white px-3 py-2.5 text-sm text-[#111827] outline-none transition-colors placeholder:text-[#9ca3af] focus:border-[#83ccbb] focus:ring-2 focus:ring-[#83ccbb]/20"
                placeholder="Enter your username"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-[13px] font-medium text-[#374151]"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-[#e5e7eb] bg-white px-3 py-2.5 text-sm text-[#111827] outline-none transition-colors placeholder:text-[#9ca3af] focus:border-[#83ccbb] focus:ring-2 focus:ring-[#83ccbb]/20"
                placeholder="Enter your password"
              />
            </div>
            {error && (
              <p className="rounded-md bg-red-50 px-3 py-2 text-[13px] text-red-600">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#83ccbb] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#6fbfac] disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
