export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      applications: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          idempotency_key: string
          regulation_version_id: string | null
          reject_reason: string | null
          roster_snapshot: NonNullable<Json>
          status: Database["public"]["Enums"]["application_status"]
          submitted_by: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          idempotency_key: string
          regulation_version_id?: string | null
          reject_reason?: string | null
          roster_snapshot?: NonNullable<Json>
          status?: Database["public"]["Enums"]["application_status"]
          submitted_by: string
          team_id: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          idempotency_key?: string
          regulation_version_id?: string | null
          reject_reason?: string | null
          roster_snapshot?: NonNullable<Json>
          status?: Database["public"]["Enums"]["application_status"]
          submitted_by?: string
          team_id?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_regulation_version_id_fkey"
            columns: ["regulation_version_id"]
            isOneToOne: false
            referencedRelation: "regulation_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity: string
          entity_id: string | null
          id: number
          reason: string | null
          tournament_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          tournament_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          tournament_id?: string | null
        }
        Relationships: []
      }
      daily_draft_entries: {
        Row: {
          draft_id: string
          id: string
          is_captain: boolean
          mmr: number
          nickname: string
          pick_no: number | null
          picked_at: string | null
          player_id: string | null
          pos: number | null
          positions: number[]
          team: string | null
          team_key: string | null
        }
        ComputedFields: never
        Insert: {
          draft_id: string
          id?: string
          is_captain?: boolean
          mmr?: number
          nickname: string
          pick_no?: number | null
          picked_at?: string | null
          player_id?: string | null
          pos?: number | null
          positions?: number[]
          team?: string | null
          team_key?: string | null
        }
        Update: {
          draft_id?: string
          id?: string
          is_captain?: boolean
          mmr?: number
          nickname?: string
          pick_no?: number | null
          picked_at?: string | null
          player_id?: string | null
          pos?: number | null
          positions?: number[]
          team?: string | null
          team_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_draft_entries_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "daily_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_draft_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "daily_players"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_drafts: {
        Row: {
          captain_a_player: string | null
          captain_a_user: string | null
          captain_b_player: string | null
          captain_b_user: string | null
          captain_players: string[] | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          first_team: string
          first_team_key: string | null
          id: string
          paused_remaining: number | null
          pick_order: string
          pick_seconds: number
          started_at: string | null
          status: string
          team_size: number
          title: string
          turn_override: string | null
          turn_override_key: string | null
          turn_started_at: string | null
          daily_team_keys: string[] | null
          daily_turn: string | null
        }
        ComputedFields: "daily_team_keys" | "daily_turn"
        Insert: {
          captain_a_player?: string | null
          captain_a_user?: string | null
          captain_b_player?: string | null
          captain_b_user?: string | null
          captain_players?: string[] | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          first_team?: string
          first_team_key?: string | null
          id?: string
          paused_remaining?: number | null
          pick_order?: string
          pick_seconds?: number
          started_at?: string | null
          status?: string
          team_size?: number
          title: string
          turn_override?: string | null
          turn_override_key?: string | null
          turn_started_at?: string | null
        }
        Update: {
          captain_a_player?: string | null
          captain_a_user?: string | null
          captain_b_player?: string | null
          captain_b_user?: string | null
          captain_players?: string[] | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          first_team?: string
          first_team_key?: string | null
          id?: string
          paused_remaining?: number | null
          pick_order?: string
          pick_seconds?: number
          started_at?: string | null
          status?: string
          team_size?: number
          title?: string
          turn_override?: string | null
          turn_override_key?: string | null
          turn_started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_drafts_captain_a_player_fkey"
            columns: ["captain_a_player"]
            isOneToOne: false
            referencedRelation: "daily_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_drafts_captain_b_player_fkey"
            columns: ["captain_b_player"]
            isOneToOne: false
            referencedRelation: "daily_players"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_players: {
        Row: {
          active: boolean
          created_at: string
          discord_username: string
          dotabuff_url: string
          id: string
          mmr: number
          nickname: string
          notes: string
          paid: boolean
          pos: number | null
          positions: number[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          discord_username?: string
          dotabuff_url?: string
          id?: string
          mmr?: number
          nickname: string
          notes?: string
          paid?: boolean
          pos?: number | null
          positions?: number[]
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          discord_username?: string
          dotabuff_url?: string
          id?: string
          mmr?: number
          nickname?: string
          notes?: string
          paid?: boolean
          pos?: number | null
          positions?: number[]
          updated_at?: string
        }
        Relationships: []
      }
      daily_roster_post: {
        Row: {
          id: boolean
          lock_token: string | null
          locked_until: string | null
          message_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          lock_token?: string | null
          locked_until?: string | null
          message_ids?: string[]
          updated_at?: string
        }
        Update: {
          id?: boolean
          lock_token?: string | null
          locked_until?: string | null
          message_ids?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      daily_sync: {
        Row: {
          id: number
          revision: number
        }
        ComputedFields: never
        Insert: {
          id: number
          revision?: number
        }
        Update: {
          id?: number
          revision?: number
        }
        Relationships: []
      }
      discord_posts: {
        Row: {
          created_at: string
          id: string
          message_id: string
          team_id: string
          tournament_id: string | null
          webhook: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          team_id: string
          tournament_id?: string | null
          webhook?: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          team_id?: string
          tournament_id?: string | null
          webhook?: string
        }
        Relationships: []
      }
      discord_role_grants: {
        Row: {
          created_at: string
          discord_id: string
          role_id: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discord_id: string
          role_id: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          discord_id?: string
          role_id?: string
          tournament_id?: string
        }
        Relationships: []
      }
      discord_roster_messages: {
        Row: {
          lock_token: string | null
          locked_until: string | null
          message_id: string | null
          team_ids: string[]
          tournament_id: string
          updated_at: string
          webhook_key: string | null
        }
        ComputedFields: never
        Insert: {
          lock_token?: string | null
          locked_until?: string | null
          message_id?: string | null
          team_ids?: string[]
          tournament_id: string
          updated_at?: string
          webhook_key?: string | null
        }
        Update: {
          lock_token?: string | null
          locked_until?: string | null
          message_id?: string | null
          team_ids?: string[]
          tournament_id?: string
          updated_at?: string
          webhook_key?: string | null
        }
        Relationships: []
      }
      discord_team_role_grants: {
        Row: {
          created_at: string
          discord_id: string
          role_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discord_id: string
          role_id: string
          team_id: string
        }
        Update: {
          created_at?: string
          discord_id?: string
          role_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "discord_team_role_grants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "discord_team_roles"
            referencedColumns: ["team_id"]
          },
        ]
      }
      discord_team_roles: {
        Row: {
          created_by_bot: boolean
          lock_token: string | null
          locked_until: string | null
          role_id: string | null
          role_name: string | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_by_bot?: boolean
          lock_token?: string | null
          locked_until?: string | null
          role_id?: string | null
          role_name?: string | null
          team_id: string
          updated_at?: string
        }
        Update: {
          created_by_bot?: boolean
          lock_token?: string | null
          locked_until?: string | null
          role_id?: string | null
          role_name?: string | null
          team_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      discord_tournament_roles: {
        Row: {
          created_by_bot: boolean
          role_id: string
          role_name: string
          tournament_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_by_bot?: boolean
          role_id: string
          role_name: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_by_bot?: boolean
          role_id?: string
          role_name?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      draft_publications: {
        Row: {
          id: number
          result: NonNullable<Json>
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          result: NonNullable<Json>
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          id?: number
          result?: NonNullable<Json>
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: []
      }
      groups: {
        Row: {
          created_at: string
          id: string
          idx: number
          name: string
          team_ids: string[]
          tournament_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idx: number
          name?: string
          team_ids?: string[]
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          idx?: number
          name?: string
          team_ids?: string[]
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          bracket: string
          created_at: string
          group_id: string | null
          id: string
          legacy_id: string | null
          loser_next_match_id: string | null
          loser_next_match_slot: string | null
          next_match_id: string | null
          next_match_slot: string | null
          round: number
          scheduled_at: string | null
          score_a: number | null
          score_b: number | null
          slot: number
          stage: Database["public"]["Enums"]["match_stage"]
          team_a_id: string | null
          team_b_id: string | null
          tournament_id: string
          updated_at: string
          version: number
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          bracket?: string
          created_at?: string
          group_id?: string | null
          id?: string
          legacy_id?: string | null
          loser_next_match_id?: string | null
          loser_next_match_slot?: string | null
          next_match_id?: string | null
          next_match_slot?: string | null
          round?: number
          scheduled_at?: string | null
          score_a?: number | null
          score_b?: number | null
          slot?: number
          stage: Database["public"]["Enums"]["match_stage"]
          team_a_id?: string | null
          team_b_id?: string | null
          tournament_id: string
          updated_at?: string
          version?: number
          winner_id?: string | null
        }
        Update: {
          bracket?: string
          created_at?: string
          group_id?: string | null
          id?: string
          legacy_id?: string | null
          loser_next_match_id?: string | null
          loser_next_match_slot?: string | null
          next_match_id?: string | null
          next_match_slot?: string | null
          round?: number
          scheduled_at?: string | null
          score_a?: number | null
          score_b?: number | null
          slot?: number
          stage?: Database["public"]["Enums"]["match_stage"]
          team_a_id?: string | null
          team_b_id?: string | null
          tournament_id?: string
          updated_at?: string
          version?: number
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_loser_next_match_id_fkey"
            columns: ["loser_next_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      placements: {
        Row: {
          created_at: string
          id: string
          place: number
          points: number
          team_id: string
          team_name: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          place: number
          points?: number
          team_id: string
          team_name?: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          id?: string
          place?: number
          points?: number
          team_id?: string
          team_name?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "placements_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "placements_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      points_ledger: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          points: number
          reason: string
          reverses_entry_id: string | null
          team_id: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          points: number
          reason?: string
          reverses_entry_id?: string | null
          team_id: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          points?: number
          reason?: string
          reverses_entry_id?: string | null
          team_id?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "points_ledger_reverses_entry_id_fkey"
            columns: ["reverses_entry_id"]
            isOneToOne: true
            referencedRelation: "points_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_ledger_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_ledger_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_photos: {
        Row: {
          caption: string
          created_at: string
          created_by: string | null
          id: string
          image_url: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          created_by?: string | null
          id?: string
          image_url: string
          profile_id: string
        }
        Update: {
          caption?: string
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_photos_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_verifications: {
        Row: {
          profile_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          profile_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string | null
        }
        Update: {
          profile_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_verifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string
          competitive_rating: number | null
          created_at: string
          discord_global_name: string
          discord_id: string | null
          discord_username: string
          id: string
          looking_for_team: boolean
          mmr: number | null
          nickname: string
          profile_url: string
          role_position: string
          team_name: string
          team_role: string
          titles: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string
          competitive_rating?: number | null
          created_at?: string
          discord_global_name?: string
          discord_id?: string | null
          discord_username?: string
          id: string
          looking_for_team?: boolean
          mmr?: number | null
          nickname?: string
          profile_url?: string
          role_position?: string
          team_name?: string
          team_role?: string
          titles?: string[]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string
          competitive_rating?: number | null
          created_at?: string
          discord_global_name?: string
          discord_id?: string | null
          discord_username?: string
          id?: string
          looking_for_team?: boolean
          mmr?: number | null
          nickname?: string
          profile_url?: string
          role_position?: string
          team_name?: string
          team_role?: string
          titles?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      regulation_versions: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          effective_from: string | null
          id: string
          published_at: string | null
          regulation_id: string
          status: Database["public"]["Enums"]["regulation_status"]
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body?: string
          created_at?: string
          effective_from?: string | null
          id?: string
          published_at?: string | null
          regulation_id: string
          status?: Database["public"]["Enums"]["regulation_status"]
          updated_at?: string
          version?: number
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          effective_from?: string | null
          id?: string
          published_at?: string | null
          regulation_id?: string
          status?: Database["public"]["Enums"]["regulation_status"]
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "regulation_versions_regulation_id_fkey"
            columns: ["regulation_id"]
            isOneToOne: false
            referencedRelation: "regulations"
            referencedColumns: ["id"]
          },
        ]
      }
      regulations: {
        Row: {
          created_at: string
          id: string
          singleton: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          singleton?: boolean
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          singleton?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_captains: {
        Row: {
          created_at: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_captains_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_invite_links: {
        Row: {
          created_at: string
          created_by: string
          team_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          team_id: string
          token: string
        }
        Update: {
          created_at?: string
          created_by?: string
          team_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invite_links_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_invites: {
        Row: {
          created_at: string
          id: string
          invited_user_id: string
          status: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invited_user_id: string
          status?: string
          team_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_user_id?: string
          status?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invites_invited_user_id_fkey"
            columns: ["invited_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_invites_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          id: string
          mmr: number | null
          nickname: string
          position: number
          profile_id: string | null
          role: string
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mmr?: number | null
          nickname: string
          position?: number
          profile_id?: string | null
          role?: string
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          mmr?: number | null
          nickname?: string
          position?: number
          profile_id?: string | null
          role?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_membership_guard: {
        Row: {
          revision: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          revision?: number
          user_id: string
        }
        Update: {
          revision?: number
          user_id?: string
        }
        Relationships: []
      }
      team_tag_guard: {
        Row: {
          revision: number
          tag: string
        }
        ComputedFields: never
        Insert: {
          revision?: number
          tag: string
        }
        Update: {
          revision?: number
          tag?: string
        }
        Relationships: []
      }
      team_write_guard: {
        Row: {
          revision: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          revision?: number
          team_id: string
        }
        Update: {
          revision?: number
          team_id?: string
        }
        Relationships: []
      }
      teams: {
        Row: {
          archived_at: string | null
          archived_owner_id: string | null
          created_at: string
          id: string
          legacy_id: string | null
          logo_url: string | null
          name: string
          owner_id: string
          tag: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          archived_owner_id?: string | null
          created_at?: string
          id?: string
          legacy_id?: string | null
          logo_url?: string | null
          name: string
          owner_id: string
          tag?: string
          updated_at?: string
          version?: number
        }
        Update: {
          archived_at?: string | null
          archived_owner_id?: string | null
          created_at?: string
          id?: string
          legacy_id?: string | null
          logo_url?: string | null
          name?: string
          owner_id?: string
          tag?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      tournament_moderators: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          id: string
          revoked_at: string | null
          tournament_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          revoked_at?: string | null
          tournament_id: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          revoked_at?: string | null
          tournament_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_moderators_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_participants: {
        Row: {
          application_id: string | null
          created_at: string
          id: string
          logo_url: string | null
          roster_snapshot: NonNullable<Json>
          seed: number | null
          team_id: string
          team_name: string
          team_tag: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          roster_snapshot?: NonNullable<Json>
          seed?: number | null
          team_id: string
          team_name: string
          team_tag?: string
          tournament_id: string
        }
        Update: {
          application_id?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          roster_snapshot?: NonNullable<Json>
          seed?: number | null
          team_id?: string
          team_name?: string
          team_tag?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_participants_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_participants_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          cancel_reason: string | null
          closed_reason: string | null
          created_at: string
          created_by: string | null
          description: string
          format: Database["public"]["Enums"]["tournament_format"]
          id: string
          image_url: string | null
          legacy_id: string | null
          mode: Database["public"]["Enums"]["tournament_mode"]
          prize_amount: number | null
          prize_currency: string | null
          prize_tba: boolean
          registration_closes_at: string | null
          registration_opens_at: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["tournament_status"]
          team_limit: number
          title: string
          updated_at: string
          venue_address: string | null
          venue_name: string | null
          version: number
          winner_team_id: string | null
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          closed_reason?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          format?: Database["public"]["Enums"]["tournament_format"]
          id?: string
          image_url?: string | null
          legacy_id?: string | null
          mode?: Database["public"]["Enums"]["tournament_mode"]
          prize_amount?: number | null
          prize_currency?: string | null
          prize_tba?: boolean
          registration_closes_at?: string | null
          registration_opens_at?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["tournament_status"]
          team_limit?: number
          title: string
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
          version?: number
          winner_team_id?: string | null
        }
        Update: {
          cancel_reason?: string | null
          closed_reason?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          format?: Database["public"]["Enums"]["tournament_format"]
          id?: string
          image_url?: string | null
          legacy_id?: string | null
          mode?: Database["public"]["Enums"]["tournament_mode"]
          prize_amount?: number | null
          prize_currency?: string | null
          prize_tba?: boolean
          registration_closes_at?: string | null
          registration_opens_at?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["tournament_status"]
          team_limit?: number
          title?: string
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
          version?: number
          winner_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_winner_team_id_fkey"
            columns: ["winner_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      team_roster: {
        Row: {
          created_at: string | null
          id: string | null
          is_captain: boolean | null
          mmr: number | null
          nickname: string | null
          position: number | null
          profile_id: string | null
          roster_slot: string | null
          team_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "team_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_invite: { Args: { p_invite_id: string }; Returns: undefined }
      add_profile_photo: {
        Args: { p_caption: string; p_image_url: string; p_profile_id: string }
        Returns: string
      }
      admin_available_teams: {
        Args: { p_offset?: number; p_search?: string; p_tournament_id: string }
        Returns: {
          id: string
          members: Json
          name: string
          tag: string
        }[]
      }
      admin_delete_team: { Args: { p_team_id: string }; Returns: undefined }
      admin_delete_tournament: {
        Args: { p_expected_version: number; p_id: string }
        Returns: undefined
      }
      admin_register_team: {
        Args: {
          p_idempotency_key: string
          p_regulation_version_id: string
          p_team_id: string
          p_tournament_id: string
        }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          idempotency_key: string
          regulation_version_id: string | null
          reject_reason: string | null
          roster_snapshot: NonNullable<Json>
          status: Database["public"]["Enums"]["application_status"]
          submitted_by: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_register_team_with_roster: {
        Args: {
          p_allow_incomplete?: boolean
          p_idempotency_key: string
          p_regulation_version_id: string
          p_team_id: string
          p_tournament_id: string
        }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          idempotency_key: string
          regulation_version_id: string | null
          reject_reason: string | null
          roster_snapshot: NonNullable<Json>
          status: Database["public"]["Enums"]["application_status"]
          submitted_by: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      amateur_player_rating_exceeded: {
        Args: { p_ratings: number[]; p_title: string }
        Returns: boolean
      }
      archive_team_internal: { Args: { p_team_id: string }; Returns: boolean }
      assign_moderator: {
        Args: { p_tournament_id: string; p_user_id: string }
        Returns: {
          assigned_at: string
          assigned_by: string | null
          id: string
          revoked_at: string | null
          tournament_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "tournament_moderators"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_invite: { Args: { p_invite_id: string }; Returns: undefined }
      change_tournament_status: {
        Args: {
          p_id: string
          p_new_status: Database["public"]["Enums"]["tournament_status"]
          p_reason?: string
        }
        Returns: {
          cancel_reason: string | null
          closed_reason: string | null
          created_at: string
          created_by: string | null
          description: string
          format: Database["public"]["Enums"]["tournament_format"]
          id: string
          image_url: string | null
          legacy_id: string | null
          mode: Database["public"]["Enums"]["tournament_mode"]
          prize_amount: number | null
          prize_currency: string | null
          prize_tba: boolean
          registration_closes_at: string | null
          registration_opens_at: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["tournament_status"]
          team_limit: number
          title: string
          updated_at: string
          venue_address: string | null
          venue_name: string | null
          version: number
          winner_team_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournaments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_discord_roster: {
        Args: { p_token: string; p_tournament_id: string }
        Returns: boolean
      }
      claim_discord_team_role: {
        Args: { p_team_id: string; p_token: string }
        Returns: boolean
      }
      create_team: { Args: { p_name: string; p_tag: string }; Returns: string }
      daily_bump: { Args: Record<PropertyKey, never>; Returns: undefined }
      daily_create_draft: { Args: { p_title: string }; Returns: string }
      daily_delete_player: { Args: { p_id: string }; Returns: undefined }
      daily_finish_draft: { Args: { p_draft: string }; Returns: undefined }
      daily_import_players: { Args: { p_players: Json }; Returns: number }
      daily_is_staff: { Args: { _uid: string }; Returns: boolean }
      daily_now: { Args: Record<PropertyKey, never>; Returns: string }
      daily_pass_turn: { Args: { p_draft: string }; Returns: undefined }
      daily_pick: {
        Args: { p_draft: string; p_entry: string }
        Returns: undefined
      }
      daily_players_private: {
        Args: Record<PropertyKey, never>
        Returns: {
          discord_username: string
          id: string
          notes: string
          paid: boolean
        }[]
      }
      daily_public_drafts: {
        Args: Record<PropertyKey, never>
        Returns: {
          captain_a_player: string
          captain_b_player: string
          completed_at: string
          created_at: string
          first_team: string
          id: string
          paused_remaining: number
          pick_order: string
          pick_seconds: number
          started_at: string
          status: string
          team_size: number
          title: string
          turn_override: string
          turn_started_at: string
        }[]
      }
      daily_public_drafts_v2: {
        Args: Record<PropertyKey, never>
        Returns: {
          captain_a_player: string
          captain_b_player: string
          captain_players: string[]
          completed_at: string
          created_at: string
          first_team: string
          id: string
          paused_remaining: number
          pick_order: string
          pick_seconds: number
          started_at: string
          status: string
          team_count: number
          team_size: number
          title: string
          turn_override: string
          turn_started_at: string
        }[]
      }
      daily_public_entries: {
        Args: { p_draft: string }
        Returns: {
          draft_id: string
          id: string
          is_captain: boolean
          mmr: number
          nickname: string
          pick_no: number
          picked_at: string
          player_id: string
          pos: number
          team: string
        }[]
      }
      daily_public_entries_v2: {
        Args: { p_draft: string }
        Returns: {
          draft_id: string
          id: string
          is_captain: boolean
          mmr: number
          nickname: string
          pick_no: number
          picked_at: string
          player_id: string
          pos: number
          positions: number[]
          team: string
        }[]
      }
      daily_public_entries_v3: {
        Args: { p_draft: string }
        Returns: {
          draft_id: string
          id: string
          is_captain: boolean
          mmr: number
          nickname: string
          pick_no: number
          picked_at: string
          player_id: string
          pos: number
          positions: number[]
          team: string
        }[]
      }
      daily_public_players: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          created_at: string
          dotabuff_url: string
          id: string
          mmr: number
          nickname: string
          pos: number
        }[]
      }
      daily_public_players_v2: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          created_at: string
          dotabuff_url: string
          id: string
          mmr: number
          nickname: string
          pos: number
          positions: number[]
        }[]
      }
      daily_require_staff: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      daily_reset_draft: { Args: { p_draft: string }; Returns: undefined }
      daily_save_player: {
        Args: {
          p_discord: string
          p_dotabuff: string
          p_id: string
          p_mmr: number
          p_nickname: string
          p_notes: string
          p_pos: number
        }
        Returns: string
      }
      daily_save_player_positions: {
        Args: {
          p_discord: string
          p_dotabuff: string
          p_id: string
          p_mmr: number
          p_nickname: string
          p_notes: string
          p_positions: number[]
        }
        Returns: string
      }
      daily_set_captains: {
        Args: {
          p_a: string
          p_a_user: string
          p_b: string
          p_b_user: string
          p_draft: string
        }
        Returns: undefined
      }
      daily_set_captains_multi: {
        Args: { p_captains: string[]; p_draft: string }
        Returns: undefined
      }
      daily_set_paused: {
        Args: { p_draft: string; p_paused: boolean }
        Returns: undefined
      }
      daily_set_player_active: {
        Args: { p_active: boolean; p_id: string }
        Returns: undefined
      }
      daily_set_player_paid: {
        Args: { p_id: string; p_paid: boolean }
        Returns: undefined
      }
      daily_start_draft: { Args: { p_draft: string }; Returns: undefined }
      daily_team_keys: {
        Args: {
          _d: Omit<
            Database["public"]["Tables"]["daily_drafts"]["Row"],
            Database["public"]["Tables"]["daily_drafts"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      daily_team_label: { Args: { p_index: number }; Returns: string }
      daily_turn: {
        Args: {
          _d: Omit<
            Database["public"]["Tables"]["daily_drafts"]["Row"],
            Database["public"]["Tables"]["daily_drafts"]["ComputedFields"]
          >
        }
        Returns: string
      }
      daily_undo_pick: { Args: { p_draft: string }; Returns: undefined }
      daily_update_draft: {
        Args: {
          p_draft: string
          p_first_team: string
          p_pick_order: string
          p_pick_seconds: number
          p_team_size: number
          p_title: string
        }
        Returns: undefined
      }
      decide_application: {
        Args: { p_accept: boolean; p_id: string; p_reason?: string }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          idempotency_key: string
          regulation_version_id: string | null
          reject_reason: string | null
          roster_snapshot: NonNullable<Json>
          status: Database["public"]["Enums"]["application_status"]
          submitted_by: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_profile_review: {
        Args: {
          p_approve: boolean
          p_profile_id: string
          p_submitted_at: string
        }
        Returns: undefined
      }
      decline_invite: { Args: { p_invite_id: string }; Returns: undefined }
      delete_draft_tournament: { Args: { p_id: string }; Returns: undefined }
      delete_profile_photo: { Args: { p_photo_id: string }; Returns: undefined }
      finish_tournament: {
        Args: { p_id: string; p_placements: Json; p_reason?: string }
        Returns: {
          cancel_reason: string | null
          closed_reason: string | null
          created_at: string
          created_by: string | null
          description: string
          format: Database["public"]["Enums"]["tournament_format"]
          id: string
          image_url: string | null
          legacy_id: string | null
          mode: Database["public"]["Enums"]["tournament_mode"]
          prize_amount: number | null
          prize_currency: string | null
          prize_tba: boolean
          registration_closes_at: string | null
          registration_opens_at: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["tournament_status"]
          team_limit: number
          title: string
          updated_at: string
          venue_address: string | null
          venue_name: string | null
          version: number
          winner_team_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournaments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      generate_freedom_calendar: {
        Args: { p_matches: Json; p_tournament_id: string }
        Returns: number
      }
      generate_structure: {
        Args: {
          p_confirm_reset?: boolean
          p_kind: string
          p_payload: Json
          p_tournament_id: string
        }
        Returns: number
      }
      get_my_discord_identity: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_profile_verification: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_team_invite_link: {
        Args: { p_regenerate?: boolean; p_team_id: string }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_legacy_team: { Args: { p: Json }; Returns: string }
      import_legacy_tournament: { Args: { p: Json }; Returns: Json }
      initialize_freedom_season: {
        Args: { p_image_url: string }
        Returns: string
      }
      invite_player: {
        Args: { p_team_id: string; p_user_id: string }
        Returns: string
      }
      is_admin: { Args: { _uid: string }; Returns: boolean }
      is_staff_for: {
        Args: { _tournament_id: string; _uid: string }
        Returns: boolean
      }
      is_team_captain: {
        Args: { _team_id: string; _uid: string }
        Returns: boolean
      }
      is_team_owner: {
        Args: { _team_id: string; _uid: string }
        Returns: boolean
      }
      join_team_by_link: { Args: { p_token: string }; Returns: string }
      list_profile_reviews: { Args: Record<PropertyKey, never>; Returns: Json }
      list_team_invites: { Args: Record<PropertyKey, never>; Returns: Json }
      lock_team_user: { Args: { p_user: string }; Returns: undefined }
      lock_team_write: { Args: { p_team: string }; Returns: undefined }
      manage_team: {
        Args: {
          p_action: string
          p_team_id: string
          p_user_id?: string
          p_value?: string
        }
        Returns: undefined
      }
      place_points: { Args: { _place: number }; Returns: number }
      preview_team_invite_link: { Args: { p_token: string }; Returns: Json }
      propagate_match_winner: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      publish_draft_result: {
        Args: { p_expected_version: number; p_result: Json }
        Returns: {
          id: number
          result: NonNullable<Json>
          updated_at: string
          updated_by: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "draft_publications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      publish_regulation: {
        Args: { p_effective_from?: string; p_version_id: string }
        Returns: {
          author_id: string | null
          body: string
          created_at: string
          effective_from: string | null
          id: string
          published_at: string | null
          regulation_id: string
          status: Database["public"]["Enums"]["regulation_status"]
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "regulation_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reacknowledge_regulation: {
        Args: { p_application_id: string; p_version_id: string }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          idempotency_key: string
          regulation_version_id: string | null
          reject_reason: string | null
          roster_snapshot: NonNullable<Json>
          status: Database["public"]["Enums"]["application_status"]
          submitted_by: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rename_team: {
        Args: { p_name: string; p_tag: string; p_team_id: string }
        Returns: undefined
      }
      revoke_moderator: {
        Args: { p_reason?: string; p_tournament_id: string; p_user_id: string }
        Returns: undefined
      }
      save_profile_for_review: {
        Args: {
          p_bio?: string
          p_looking_for_team?: boolean
          p_mmr: number
          p_nickname: string
          p_profile_url: string
          p_role_position?: string
        }
        Returns: Json
      }
      search_team_players: {
        Args: { p_query: string; p_team_id: string }
        Returns: Json
      }
      set_match_schedule: {
        Args: { p_match_id: string; p_reason?: string; p_scheduled_at: string }
        Returns: {
          bracket: string
          created_at: string
          group_id: string | null
          id: string
          legacy_id: string | null
          loser_next_match_id: string | null
          loser_next_match_slot: string | null
          next_match_id: string | null
          next_match_slot: string | null
          round: number
          scheduled_at: string | null
          score_a: number | null
          score_b: number | null
          slot: number
          stage: Database["public"]["Enums"]["match_stage"]
          team_a_id: string | null
          team_b_id: string | null
          tournament_id: string
          updated_at: string
          version: number
          winner_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "matches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_match_score: {
        Args: {
          p_match_id: string
          p_reason?: string
          p_score_a: number
          p_score_b: number
        }
        Returns: {
          bracket: string
          created_at: string
          group_id: string | null
          id: string
          legacy_id: string | null
          loser_next_match_id: string | null
          loser_next_match_slot: string | null
          next_match_id: string | null
          next_match_slot: string | null
          round: number
          scheduled_at: string | null
          score_a: number | null
          score_b: number | null
          slot: number
          stage: Database["public"]["Enums"]["match_stage"]
          team_a_id: string | null
          team_b_id: string | null
          tournament_id: string
          updated_at: string
          version: number
          winner_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "matches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_member_slot: {
        Args: { p_position: number; p_team_id: string; p_user_id: string }
        Returns: undefined
      }
      set_my_avatar: { Args: { p_avatar_url: string }; Returns: undefined }
      set_user_role: {
        Args: {
          new_role: Database["public"]["Enums"]["app_role"]
          target: string
        }
        Returns: undefined
      }
      submit_application: {
        Args: {
          p_idempotency_key: string
          p_regulation_version_id: string
          p_team_id: string
          p_tournament_id: string
        }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          idempotency_key: string
          regulation_version_id: string | null
          reject_reason: string | null
          roster_snapshot: NonNullable<Json>
          status: Database["public"]["Enums"]["application_status"]
          submitted_by: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      team_actor: { Args: Record<PropertyKey, never>; Returns: string }
      team_system_version: { Args: Record<PropertyKey, never>; Returns: number }
      tournament_is_public: {
        Args: { _tournament_id: string }
        Returns: boolean
      }
      transfer_team_owner: {
        Args: { p_team_id: string; p_user_id: string }
        Returns: undefined
      }
      update_my_profile: {
        Args: {
          p_bio: string
          p_looking_for_team: boolean
          p_nickname: string
          p_profile_url: string
          p_role_position: string
          p_team_name: string
          p_team_role: string
        }
        Returns: undefined
      }
      upsert_tournament: {
        Args: { expected_version?: number; payload: Json }
        Returns: {
          cancel_reason: string | null
          closed_reason: string | null
          created_at: string
          created_by: string | null
          description: string
          format: Database["public"]["Enums"]["tournament_format"]
          id: string
          image_url: string | null
          legacy_id: string | null
          mode: Database["public"]["Enums"]["tournament_mode"]
          prize_amount: number | null
          prize_currency: string | null
          prize_tba: boolean
          registration_closes_at: string | null
          registration_opens_at: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["tournament_status"]
          team_limit: number
          title: string
          updated_at: string
          venue_address: string | null
          venue_name: string | null
          version: number
          winner_team_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournaments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      withdraw_application: {
        Args: { p_id: string }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          idempotency_key: string
          regulation_version_id: string | null
          reject_reason: string | null
          roster_snapshot: NonNullable<Json>
          status: Database["public"]["Enums"]["application_status"]
          submitted_by: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      write_audit: {
        Args: {
          _action: string
          _after: Json
          _before: Json
          _entity: string
          _entity_id: string
          _reason: string
          _tournament_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      application_status: "pending" | "accepted" | "rejected" | "withdrawn"
      match_stage: "group" | "playoff"
      regulation_status: "draft" | "published"
      tournament_format:
        | "groups_playoff"
        | "single_elim"
        | "round_robin"
        | "double_elim"
      tournament_mode: "online" | "offline"
      tournament_status:
        | "draft"
        | "announced"
        | "registration_open"
        | "registration_closed"
        | "live"
        | "finished"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
      application_status: ["pending", "accepted", "rejected", "withdrawn"],
      match_stage: ["group", "playoff"],
      regulation_status: ["draft", "published"],
      tournament_format: [
        "groups_playoff",
        "single_elim",
        "round_robin",
        "double_elim",
      ],
      tournament_mode: ["online", "offline"],
      tournament_status: [
        "draft",
        "announced",
        "registration_open",
        "registration_closed",
        "live",
        "finished",
        "cancelled",
      ],
    },
  },
} as const
