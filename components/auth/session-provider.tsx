"use client"

/**
 * Supabase session provider (Phase 2).
 *
 * - Subscribes to supabase.auth (getSession on mount + onAuthStateChange).
 * - On sign-in: hands the user id to the hybrid storage layer and runs the
 *   initial pull/merge. First login (empty remote) auto-uploads local souls
 *   (sample token / demo-wallet artifacts excluded by the storage layer)
 *   and shows a toast — no blocking prompts (handoff §6.6).
 * - On sign-out: clears the user id (storage degrades to local-only).
 * - Mirrors the connected wallet address into the storage layer so the
 *   demo/sample wallet can never sync (handoff §7.4).
 *
 * Everything is a no-op when the Supabase client is null (env unset).
 */

import type React from "react"
import { createContext, useContext, useEffect, useRef, useState } from "react"
import type { User } from "@supabase/supabase-js"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import {
  mergeFromRemote,
  setCurrentUserId,
  setCurrentWalletAddress,
} from "@/lib/storage-wrapper"
import { useWallet } from "@/components/wallet/wallet-provider"

interface SupabaseSessionContextType {
  user: User | null
  /** True until the initial getSession() has resolved. */
  isLoading: boolean
  /** False when Supabase env vars are unset — auth UI should hide itself. */
  isEnabled: boolean
  signOut: () => Promise<void>
}

const SupabaseSessionContext = createContext<SupabaseSessionContextType>({
  user: null,
  isLoading: true,
  isEnabled: false,
  signOut: async () => {},
})

export const useSupabaseSession = () => useContext(SupabaseSessionContext)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const { address } = useWallet()
  // Guards the initial merge so TOKEN_REFRESHED / repeat events don't re-run it.
  const mergedForUserRef = useRef<string | null>(null)

  // Keep the storage layer's wallet gate in sync with the connected wallet
  // (the demo/sample wallet disables cloud sync inside storage-hybrid).
  useEffect(() => {
    setCurrentWalletAddress(address)
  }, [address])

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false)
      return
    }

    const handleUser = (nextUser: User | null) => {
      setUser(nextUser)
      setCurrentUserId(nextUser?.id ?? null)

      if (!nextUser) {
        mergedForUserRef.current = null
        return
      }
      if (mergedForUserRef.current === nextUser.id) return
      mergedForUserRef.current = nextUser.id

      mergeFromRemote()
        .then((summary) => {
          if (summary.firstLogin && summary.uploaded > 0) {
            toast.success(
              `Synced ${summary.uploaded} soul${summary.uploaded === 1 ? "" : "s"} to your account`,
            )
          }
          // Never claim success for souls that only got QUEUED — a failed
          // upload keeps them dirty and they retry on the next flush.
          if (summary.queued > summary.uploaded) {
            const pending = summary.queued - summary.uploaded
            toast.error(
              `${pending} soul${pending === 1 ? "" : "s"} couldn't sync yet — they're safe in this browser and will retry`,
            )
          }
        })
        .catch((e) => {
          console.error("Initial soul sync failed", e)
        })
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        handleUser(data.session?.user ?? null)
      })
      .finally(() => setIsLoading(false))

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      handleUser(session?.user ?? null)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  const signOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) {
      toast.error("Sign out failed", { description: error.message })
      return
    }
    // onAuthStateChange also fires, but clear eagerly for snappy UI.
    setUser(null)
    setCurrentUserId(null)
    mergedForUserRef.current = null
    toast.success("Signed out", {
      description: "Your souls stay saved in this browser.",
    })
  }

  return (
    <SupabaseSessionContext.Provider
      value={{ user, isLoading, isEnabled: supabase !== null, signOut }}
    >
      {children}
    </SupabaseSessionContext.Provider>
  )
}
