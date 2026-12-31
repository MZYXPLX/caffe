export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      admins: {
        Row: {
          added_by: string | null
          created_at: string
          user_id: string
        }
        Insert: {
          added_by?: string | null
          created_at?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admins_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          author_id: string
          community_id: string
          counts: boolean
          created_at: string
          deleted_at: string | null
          event_id: string | null
          id: string
          text: string
        }
        Insert: {
          author_id: string
          community_id: string
          counts?: boolean
          created_at?: string
          deleted_at?: string | null
          event_id?: string | null
          id?: string
          text: string
        }
        Update: {
          author_id?: string
          community_id?: string
          counts?: boolean
          created_at?: string
          deleted_at?: string | null
          event_id?: string | null
          id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          card_slots: number
          created_at: string
          id: string
          max_drinks_per_scan: number
          name: string
          reward_text: string
        }
        Insert: {
          card_slots: number
          created_at?: string
          id?: string
          max_drinks_per_scan?: number
          name: string
          reward_text: string
        }
        Update: {
          card_slots?: number
          created_at?: string
          id?: string
          max_drinks_per_scan?: number
          name?: string
          reward_text?: string
        }
        Relationships: []
      }
      cafe_scores: {
        Row: {
          atmosphere: number | null
          cafe_id: string
          coffee: number | null
          computed_at: string
          rank_in_area: number | null
          rank_in_city: number | null
          rating: number | null
          reviews: number
          score: number | null
          service: number | null
        }
        Insert: {
          atmosphere?: number | null
          cafe_id: string
          coffee?: number | null
          computed_at: string
          rank_in_area?: number | null
          rank_in_city?: number | null
          rating?: number | null
          reviews: number
          score?: number | null
          service?: number | null
        }
        Update: {
          atmosphere?: number | null
          cafe_id?: string
          coffee?: number | null
          computed_at?: string
          rank_in_area?: number | null
          rank_in_city?: number | null
          rating?: number | null
          reviews?: number
          score?: number | null
          service?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cafe_scores_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: true
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
        ]
      }
      cafe_staff: {
        Row: {
          cafe_id: string
          created_at: string
          display_name: string
          id: string
          removed_at: string | null
          role: Database["public"]["Enums"]["staff_role"]
          user_id: string | null
        }
        Insert: {
          cafe_id: string
          created_at?: string
          display_name: string
          id?: string
          removed_at?: string | null
          role?: Database["public"]["Enums"]["staff_role"]
          user_id?: string | null
        }
        Update: {
          cafe_id?: string
          created_at?: string
          display_name?: string
          id?: string
          removed_at?: string | null
          role?: Database["public"]["Enums"]["staff_role"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cafe_staff_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cafe_staff_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cafes: {
        Row: {
          address: string | null
          area: string
          brand_id: string | null
          building: Database["public"]["Enums"]["cafe_building"]
          card_since: string | null
          city: string
          created_at: string
          description: string | null
          has_card: boolean
          hours: Json
          id: string
          live_at: string | null
          location: unknown
          look_changed_at: string | null
          name: string
          paint: Database["public"]["Enums"]["cafe_paint"]
          phone: string | null
          photos: string[]
          short_name: string | null
          status: Database["public"]["Enums"]["cafe_status"]
        }
        Insert: {
          address?: string | null
          area: string
          brand_id?: string | null
          building?: Database["public"]["Enums"]["cafe_building"]
          card_since?: string | null
          city?: string
          created_at?: string
          description?: string | null
          has_card?: boolean
          hours?: Json
          id?: string
          live_at?: string | null
          location: unknown
          look_changed_at?: string | null
          name: string
          paint?: Database["public"]["Enums"]["cafe_paint"]
          phone?: string | null
          photos?: string[]
          short_name?: string | null
          status?: Database["public"]["Enums"]["cafe_status"]
        }
        Update: {
          address?: string | null
          area?: string
          brand_id?: string | null
          building?: Database["public"]["Enums"]["cafe_building"]
          card_since?: string | null
          city?: string
          created_at?: string
          description?: string | null
          has_card?: boolean
          hours?: Json
          id?: string
          live_at?: string | null
          location?: unknown
          look_changed_at?: string | null
          name?: string
          paint?: Database["public"]["Enums"]["cafe_paint"]
          phone?: string | null
          photos?: string[]
          short_name?: string | null
          status?: Database["public"]["Enums"]["cafe_status"]
        }
        Relationships: [
          {
            foreignKeyName: "cafes_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      cards: {
        Row: {
          brand_id: string
          created_at: string
          punches: number
          slots: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          punches?: number
          slots?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          punches?: number
          slots?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cards_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_progress: {
        Row: {
          challenge_id: string
          completed_at: string | null
          done: number
          updated_at: string
          user_id: string
          xp_paid: number
        }
        Insert: {
          challenge_id: string
          completed_at?: string | null
          done: number
          updated_at?: string
          user_id: string
          xp_paid?: number
        }
        Update: {
          challenge_id?: string
          completed_at?: string | null
          done?: number
          updated_at?: string
          user_id?: string
          xp_paid?: number
        }
        Relationships: [
          {
            foreignKeyName: "challenge_progress_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          active: boolean
          created_at: string
          ends_at: string
          goal: number
          id: string
          kind: string
          params: Json
          season_id: string
          short_title: string
          starts_at: string
          title: string
          xp: number
        }
        Insert: {
          active?: boolean
          created_at?: string
          ends_at: string
          goal?: number
          id?: string
          kind: string
          params: Json
          season_id: string
          short_title: string
          starts_at: string
          title: string
          xp: number
        }
        Update: {
          active?: boolean
          created_at?: string
          ends_at?: string
          goal?: number
          id?: string
          kind?: string
          params?: Json
          season_id?: string
          short_title?: string
          starts_at?: string
          title?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "challenges_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: {
          about: string
          area: string
          created_at: string
          hidden_at: string | null
          hidden_by: string | null
          id: string
          kind: string
          mark: string | null
          name: string
          often: string
          photos: string[]
          slug: string
          tag: string
          whatsapp: string | null
          member_count: number | null
        }
        Insert: {
          about?: string
          area: string
          created_at?: string
          hidden_at?: string | null
          hidden_by?: string | null
          id?: string
          kind: string
          mark?: string | null
          name: string
          often: string
          photos?: string[]
          slug: string
          tag: string
          whatsapp?: string | null
        }
        Update: {
          about?: string
          area?: string
          created_at?: string
          hidden_at?: string | null
          hidden_by?: string | null
          id?: string
          kind?: string
          mark?: string | null
          name?: string
          often?: string
          photos?: string[]
          slug?: string
          tag?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "communities_hidden_by_fkey"
            columns: ["hidden_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      community_alerts: {
        Row: {
          announcements: boolean
          community_id: string
          events: boolean
          user_id: string
        }
        Insert: {
          announcements?: boolean
          community_id: string
          events?: boolean
          user_id: string
        }
        Update: {
          announcements?: boolean
          community_id?: string
          events?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_alerts_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      community_followers: {
        Row: {
          community_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          community_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          community_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_followers_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_followers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      community_members: {
        Row: {
          community_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          community_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          community_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_members_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      community_roles: {
        Row: {
          community_id: string
          created_at: string
          display_name: string
          role: Database["public"]["Enums"]["community_role"]
          user_id: string
        }
        Insert: {
          community_id: string
          created_at?: string
          display_name: string
          role?: Database["public"]["Enums"]["community_role"]
          user_id: string
        }
        Update: {
          community_id?: string
          created_at?: string
          display_name?: string
          role?: Database["public"]["Enums"]["community_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_roles_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      community_season_results: {
        Row: {
          attended: number
          cafe_ids: string[]
          community_id: string
          created_at: string
          events: number
          open_attended: number | null
          open_cafe_ids: string[] | null
          open_events: number | null
          open_rank: number | null
          rank: number
          season_id: string
        }
        Insert: {
          attended: number
          cafe_ids: string[]
          community_id: string
          created_at?: string
          events: number
          open_attended?: number | null
          open_cafe_ids?: string[] | null
          open_events?: number | null
          open_rank?: number | null
          rank: number
          season_id: string
        }
        Update: {
          attended?: number
          cafe_ids?: string[]
          community_id?: string
          created_at?: string
          events?: number
          open_attended?: number | null
          open_cafe_ids?: string[] | null
          open_events?: number | null
          open_rank?: number | null
          rank?: number
          season_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_season_results_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_season_results_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      counter_devices: {
        Row: {
          cafe_id: string
          created_at: string
          created_by: string | null
          id: string
          last_used_at: string | null
          revoked_at: string | null
          revoked_by: string | null
        }
        Insert: {
          cafe_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Update: {
          cafe_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "counter_devices_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_devices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_devices_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          platform: Database["public"]["Enums"]["device_platform"]
          push_token: string | null
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform: Database["public"]["Enums"]["device_platform"]
          push_token?: string | null
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: Database["public"]["Enums"]["device_platform"]
          push_token?: string | null
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      event_attendance: {
        Row: {
          created_at: string
          event_id: string
          user_id: string
          visit_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          user_id: string
          visit_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          user_id?: string
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendance_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendance_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendance_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: true
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      event_requests: {
        Row: {
          answer_by: string
          answered_at: string | null
          answered_by: string | null
          cafe_id: string
          ends_at: string
          event_id: string
          id: number
          kind: string
          note: string
          reason: string | null
          requested_at: string
          requested_by: string | null
          starts_at: string
          status: string
        }
        Insert: {
          answer_by: string
          answered_at?: string | null
          answered_by?: string | null
          cafe_id: string
          ends_at: string
          event_id: string
          id?: never
          kind: string
          note?: string
          reason?: string | null
          requested_at?: string
          requested_by?: string | null
          starts_at: string
          status?: string
        }
        Update: {
          answer_by?: string
          answered_at?: string | null
          answered_by?: string | null
          cafe_id?: string
          ends_at?: string
          event_id?: string
          id?: never
          kind?: string
          note?: string
          reason?: string | null
          requested_at?: string
          requested_by?: string | null
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_requests_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "cafe_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_requests_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_requests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      event_rsvps: {
        Row: {
          again: boolean
          created_at: string
          event_id: string
          queued_at: string | null
          status: Database["public"]["Enums"]["rsvp_status"]
          updated_at: string
          user_id: string
          walk_in_at: string | null
        }
        Insert: {
          again?: boolean
          created_at?: string
          event_id: string
          queued_at?: string | null
          status: Database["public"]["Enums"]["rsvp_status"]
          updated_at?: string
          user_id: string
          walk_in_at?: string | null
        }
        Update: {
          again?: boolean
          created_at?: string
          event_id?: string
          queued_at?: string | null
          status?: Database["public"]["Enums"]["rsvp_status"]
          updated_at?: string
          user_id?: string
          walk_in_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_rsvps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          approval: boolean
          asked: boolean
          audience: string
          cafe_id: string
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          capacity: number
          community_id: string
          created_at: string
          description: string
          ends_at: string
          id: string
          moved_at: string | null
          repeats: string
          series_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["event_status"]
          title: string
          walk_ins: boolean
          withdrawn: boolean
          going_count: number | null
          perk: string | null
          places_left: number | null
        }
        Insert: {
          approval?: boolean
          asked?: boolean
          audience?: string
          cafe_id: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          capacity: number
          community_id: string
          created_at?: string
          description?: string
          ends_at: string
          id?: string
          moved_at?: string | null
          repeats?: string
          series_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["event_status"]
          title: string
          walk_ins?: boolean
          withdrawn?: boolean
        }
        Update: {
          approval?: boolean
          asked?: boolean
          audience?: string
          cafe_id?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          capacity?: number
          community_id?: string
          created_at?: string
          description?: string
          ends_at?: string
          id?: string
          moved_at?: string | null
          repeats?: string
          series_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["event_status"]
          title?: string
          walk_ins?: boolean
          withdrawn?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "events_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      flags: {
        Row: {
          cafe_id: string | null
          created_at: string
          detail: Json
          event_id: string | null
          id: string
          kind: string
          note: string | null
          resolved_at: string | null
          resolved_by: string | null
          staff_id: string | null
          status: string
          user_id: string | null
          visit_id: string | null
        }
        Insert: {
          cafe_id?: string | null
          created_at?: string
          detail?: Json
          event_id?: string | null
          id?: string
          kind: string
          note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          staff_id?: string | null
          status?: string
          user_id?: string | null
          visit_id?: string | null
        }
        Update: {
          cafe_id?: string | null
          created_at?: string
          detail?: Json
          event_id?: string | null
          id?: string
          kind?: string
          note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          staff_id?: string | null
          status?: string
          user_id?: string | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flags_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "cafe_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      hidden_people: {
        Row: {
          created_at: string
          hidden_user_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          hidden_user_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          hidden_user_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_people_hidden_user_id_fkey"
            columns: ["hidden_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_people_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: number
          kind: string
          read_at: string | null
          source_key: string
          target: Json | null
          title: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: never
          kind: string
          read_at?: string | null
          source_key: string
          target?: Json | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: never
          kind?: string
          read_at?: string | null
          source_key?: string
          target?: Json | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      punch_ledger: {
        Row: {
          brand_id: string
          cafe_id: string
          created_at: string
          delta: number
          id: number
          reason: string
          reverses: number | null
          reward_id: string | null
          share_id: string | null
          staff_id: string | null
          user_id: string
          visit_id: string | null
        }
        Insert: {
          brand_id: string
          cafe_id: string
          created_at?: string
          delta: number
          id?: never
          reason: string
          reverses?: number | null
          reward_id?: string | null
          share_id?: string | null
          staff_id?: string | null
          user_id: string
          visit_id?: string | null
        }
        Update: {
          brand_id?: string
          cafe_id?: string
          created_at?: string
          delta?: number
          id?: never
          reason?: string
          reverses?: number | null
          reward_id?: string | null
          share_id?: string | null
          staff_id?: string | null
          user_id?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "punch_ledger_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_ledger_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_ledger_reverses_fkey"
            columns: ["reverses"]
            isOneToOne: true
            referencedRelation: "punch_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_ledger_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_ledger_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "cafe_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "punch_ledger_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      review_replies: {
        Row: {
          body: string
          created_at: string
          edited_at: string
          replied_by: string | null
          review_id: string
        }
        Insert: {
          body: string
          created_at?: string
          edited_at?: string
          replied_by?: string | null
          review_id: string
        }
        Update: {
          body?: string
          created_at?: string
          edited_at?: string
          replied_by?: string | null
          review_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_replies_replied_by_fkey"
            columns: ["replied_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_replies_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: true
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      review_reports: {
        Row: {
          answer_by: string
          created_at: string
          id: string
          note: string
          reason: string
          reporter_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          review_id: string
          source: string
          status: string
        }
        Insert: {
          answer_by?: string
          created_at?: string
          id?: string
          note?: string
          reason: string
          reporter_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          review_id: string
          source: string
          status?: string
        }
        Update: {
          answer_by?: string
          created_at?: string
          id?: string
          note?: string
          reason?: string
          reporter_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          review_id?: string
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_reports_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      review_terms_acceptances: {
        Row: {
          accepted_at: string
          user_id: string
          version: string
        }
        Insert: {
          accepted_at?: string
          user_id: string
          version: string
        }
        Update: {
          accepted_at?: string
          user_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_terms_acceptances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          atmosphere: number | null
          body: string
          cafe_id: string
          checked_in: boolean
          coffee: number | null
          created_at: string
          edited_at: string
          id: string
          removed_at: string | null
          removed_by: string | null
          service: number | null
          stars: number
          tags: string[]
          user_id: string
          visit_id: string | null
          visited_at: string
        }
        Insert: {
          atmosphere?: number | null
          body?: string
          cafe_id: string
          checked_in?: boolean
          coffee?: number | null
          created_at?: string
          edited_at?: string
          id?: string
          removed_at?: string | null
          removed_by?: string | null
          service?: number | null
          stars: number
          tags?: string[]
          user_id: string
          visit_id?: string | null
          visited_at: string
        }
        Update: {
          atmosphere?: number | null
          body?: string
          cafe_id?: string
          checked_in?: boolean
          coffee?: number | null
          created_at?: string
          edited_at?: string
          id?: string
          removed_at?: string | null
          removed_by?: string | null
          service?: number | null
          stars?: number
          tags?: string[]
          user_id?: string
          visit_id?: string | null
          visited_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_removed_by_fkey"
            columns: ["removed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          brand_id: string
          cafe_id: string
          created_at: string
          expires_at: string
          id: string
          redeemed_at: string | null
          redeemed_cafe_id: string | null
          redeemed_staff_id: string | null
          reward_text: string
          user_id: string
          visit_id: string | null
          voided_at: string | null
        }
        Insert: {
          brand_id: string
          cafe_id: string
          created_at?: string
          expires_at: string
          id?: string
          redeemed_at?: string | null
          redeemed_cafe_id?: string | null
          redeemed_staff_id?: string | null
          reward_text: string
          user_id: string
          visit_id?: string | null
          voided_at?: string | null
        }
        Update: {
          brand_id?: string
          cafe_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          redeemed_at?: string | null
          redeemed_cafe_id?: string | null
          redeemed_staff_id?: string | null
          reward_text?: string
          user_id?: string
          visit_id?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rewards_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rewards_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rewards_redeemed_cafe_id_fkey"
            columns: ["redeemed_cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rewards_redeemed_staff_id_fkey"
            columns: ["redeemed_staff_id"]
            isOneToOne: false
            referencedRelation: "cafe_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rewards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rewards_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      season_results: {
        Row: {
          cafes: number
          created_at: string
          events: number
          rank: number
          season_id: string
          seen_at: string | null
          user_id: string
          xp: number
        }
        Insert: {
          cafes?: number
          created_at?: string
          events?: number
          rank: number
          season_id: string
          seen_at?: string | null
          user_id: string
          xp: number
        }
        Update: {
          cafes?: number
          created_at?: string
          events?: number
          rank?: number
          season_id?: string
          seen_at?: string | null
          user_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_results_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      season_totals: {
        Row: {
          reached_at: string
          season_id: string
          user_id: string
          xp: number
        }
        Insert: {
          reached_at?: string
          season_id: string
          user_id: string
          xp?: number
        }
        Update: {
          reached_at?: string
          season_id?: string
          user_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_totals_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_totals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          city: string
          closed_at: string | null
          created_at: string
          ends_at: string
          id: string
          people: number | null
          starts_at: string
          top_xp: number | null
        }
        Insert: {
          city: string
          closed_at?: string | null
          created_at?: string
          ends_at: string
          id?: string
          people?: number | null
          starts_at: string
          top_xp?: number | null
        }
        Update: {
          city?: string
          closed_at?: string | null
          created_at?: string
          ends_at?: string
          id?: string
          people?: number | null
          starts_at?: string
          top_xp?: number | null
        }
        Relationships: []
      }
      users: {
        Row: {
          created_at: string
          display_name: string | null
          hidden_from_boards: boolean
          id: string
          phone: string | null
          show_name: boolean
          show_name_asked: boolean
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          hidden_from_boards?: boolean
          id: string
          phone?: string | null
          show_name?: boolean
          show_name_asked?: boolean
        }
        Update: {
          created_at?: string
          display_name?: string | null
          hidden_from_boards?: boolean
          id?: string
          phone?: string | null
          show_name?: boolean
          show_name_asked?: boolean
        }
        Relationships: []
      }
      visits: {
        Row: {
          cafe_id: string
          code_window: number | null
          created_at: string
          device_id: string | null
          drinks: number
          event_id: string | null
          id: string
          method: string
          staff_id: string
          undone_at: string | null
          undone_staff_id: string | null
          user_id: string
        }
        Insert: {
          cafe_id: string
          code_window?: number | null
          created_at?: string
          device_id?: string | null
          drinks: number
          event_id?: string | null
          id?: string
          method?: string
          staff_id: string
          undone_at?: string | null
          undone_staff_id?: string | null
          user_id: string
        }
        Update: {
          cafe_id?: string
          code_window?: number | null
          created_at?: string
          device_id?: string | null
          drinks?: number
          event_id?: string | null
          id?: string
          method?: string
          staff_id?: string
          undone_at?: string | null
          undone_staff_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visits_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "cafe_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_undone_staff_id_fkey"
            columns: ["undone_staff_id"]
            isOneToOne: false
            referencedRelation: "cafe_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_ledger: {
        Row: {
          cafe_id: string | null
          city: string
          created_at: string
          delta: number
          id: number
          season_id: string
          source: string
          source_id: string
          user_id: string
          visit_id: string | null
        }
        Insert: {
          cafe_id?: string | null
          city: string
          created_at?: string
          delta: number
          id?: never
          season_id: string
          source: string
          source_id: string
          user_id: string
          visit_id?: string | null
        }
        Update: {
          cafe_id?: string | null
          city?: string
          created_at?: string
          delta?: number
          id?: never
          season_id?: string
          source?: string
          source_id?: string
          user_id?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "xp_ledger_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_ledger_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_ledger_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_meeting_terms: {
        Args: { p_adult: boolean; p_version: string }
        Returns: undefined
      }
      accept_review_terms: { Args: { p_version: string }; Returns: undefined }
      account_losses: { Args: never; Returns: Json }
      add_friend: { Args: { p_code: string }; Returns: Json }
      add_page_photo: {
        Args: { p_path: string; p_pile?: string }
        Returns: Json
      }
      announcement_reach: { Args: { p_community_id: string }; Returns: Json }
      answer_hangout_request: {
        Args: { p_accept: boolean; p_hangout_id: string; p_person_id: string }
        Returns: Json
      }
      answer_join_request: {
        Args: { p_answer: string; p_event_id: string; p_user_id: string }
        Returns: Json
      }
      answer_payment: {
        Args: {
          p_note?: string
          p_payment_id: string
          p_reason?: string
          p_received: boolean
        }
        Returns: Json
      }
      app_start: { Args: never; Returns: Json }
      arrange_page_photos: {
        Args: { p_activities: string[]; p_coffee: string[] }
        Returns: Json
      }
      ask_for_card: { Args: { p_cafe_id: string }; Returns: string[] }
      ask_hangout: { Args: { p_hangout_id: string }; Returns: Json }
      block_person: { Args: { p_person_id: string }; Returns: undefined }
      cafe_page: { Args: { p_cafe_id: string }; Returns: Json }
      cafe_reviews: {
        Args: {
          p_cafe_id: string
          p_limit?: number
          p_offset?: number
          p_sort?: string
        }
        Returns: Json
      }
      cancel_event: {
        Args: { p_event_id: string; p_reason?: string; p_scope?: string }
        Returns: Json
      }
      cancel_hangout: { Args: { p_hangout_id: string }; Returns: Json }
      challenge_detail: { Args: { p_challenge_id: string }; Returns: Json }
      change_event: {
        Args: {
          p_cafe_id?: string
          p_capacity?: number
          p_description?: string
          p_ends_at?: string
          p_event_id: string
          p_starts_at?: string
          p_walk_ins?: boolean
        }
        Returns: Json
      }
      change_hangout: {
        Args: {
          p_cafe_id?: string
          p_hangout_id: string
          p_lat?: number
          p_lon?: number
          p_people?: number
          p_place?: string
          p_starts_at?: string
          p_title?: string
          p_women_only?: boolean
        }
        Returns: Json
      }
      chat_changes: {
        Args: { p_chat_id: string; p_since: number }
        Returns: Json
      }
      chat_page: {
        Args: { p_before?: number; p_chat_id: string; p_limit?: number }
        Returns: Json
      }
      chat_typing: { Args: { p_chat_id: string }; Returns: undefined }
      check_in: {
        Args: { p_cafe_id: string; p_end_hangout?: boolean; p_id: string }
        Returns: Json
      }
      check_pushes: { Args: { p_receipts: Json }; Returns: number }
      check_request: { Args: never; Returns: undefined }
      claim_pushes: { Args: { p_limit?: number }; Returns: Json }
      clear_chat: { Args: { p_chat_id: string }; Returns: undefined }
      clear_event_price: {
        Args: { p_event_id: string; p_whole_run?: boolean }
        Returns: Json
      }
      close_ended_seasons: { Args: never; Returns: number }
      communities_meet_at: { Args: never; Returns: Json }
      community_announcements: {
        Args: { p_community_id: string }
        Returns: Json
      }
      community_board: {
        Args: { p_city: string; p_season?: string }
        Returns: Json
      }
      community_by_invite: { Args: { p_code: string }; Returns: Json }
      community_events: { Args: { p_community_id?: string }; Returns: Json }
      community_more: { Args: { p_community_id: string }; Returns: Json }
      community_shown_members: {
        Args: { p_community_id: string }
        Returns: {
          name: string
          user_id: string
        }[]
      }
      confirm_refund: { Args: { p_payment_id: string }; Returns: Json }
      correct_verified_woman: {
        Args: { p_note: string; p_person_id: string; p_woman: boolean }
        Returns: undefined
      }
      count_verification_step: { Args: { p_step: string }; Returns: undefined }
      counter_answer_event: {
        Args: {
          p_accept: boolean
          p_event_id: string
          p_perk?: string
          p_reason?: string
          p_shift_token: string
        }
        Returns: Json
      }
      counter_event_request: {
        Args: { p_event_id: string; p_shift_token: string }
        Returns: Json
      }
      counter_event_requests: { Args: { p_shift_token: string }; Returns: Json }
      counter_lock: { Args: { p_shift_token: string }; Returns: boolean }
      counter_shift: {
        Args: { p_shift_token: string }
        Returns: {
          cafe_name: string
          display_name: string
          expires_at: string
          role: Database["public"]["Enums"]["staff_role"]
          staff_id: string
        }[]
      }
      counter_staff: { Args: { p_counter_secret: string }; Returns: Json }
      counter_turn_off: {
        Args: { p_counter_secret: string; p_pin: string; p_staff_id: string }
        Returns: {
          attempts_left: number
          locked_until: string
          status: string
        }[]
      }
      counter_unlock: {
        Args: { p_counter_secret: string; p_pin: string; p_staff_id: string }
        Returns: {
          attempts_left: number
          expires_at: string
          locked_until: string
          shift_token: string
          status: string
        }[]
      }
      create_challenge: {
        Args: {
          p_city: string
          p_ends_at?: string
          p_kind: string
          p_params: Json
          p_short_title: string
          p_starts_at?: string
          p_title: string
          p_xp: number
        }
        Returns: string
      }
      decide_verification: {
        Args: {
          p_approve: boolean
          p_note?: string
          p_reason?: string
          p_try_id: string
          p_woman?: boolean
        }
        Returns: Json
      }
      delete_announcement: {
        Args: { p_announcement_id: string }
        Returns: boolean
      }
      delete_chat_message: {
        Args: { p_everyone: boolean; p_message_id: string }
        Returns: undefined
      }
      delete_my_account: { Args: never; Returns: undefined }
      delete_my_review: { Args: { p_cafe_id: string }; Returns: undefined }
      delete_old_notifications: { Args: never; Returns: number }
      edit_community_page: {
        Args: {
          p_about?: string
          p_community_id: string
          p_kind?: string
          p_whatsapp?: string
        }
        Returns: Json
      }
      event_button: { Args: { p_event_id: string }; Returns: Json }
      event_check_in: { Args: { p_visit_id: string }; Returns: Json }
      event_join_requests: { Args: { p_event_id: string }; Returns: Json }
      event_page: { Args: { p_event_id: string }; Returns: Json }
      event_payments: { Args: { p_event_id: string }; Returns: Json }
      event_shown_going: {
        Args: { p_event_id: string }
        Returns: {
          name: string
          user_id: string
        }[]
      }
      event_text_warnings: {
        Args: {
          p_cafe_id?: string
          p_community_id: string
          p_event_id?: string
          p_text: string
        }
        Returns: Json
      }
      explore_cafes: {
        Args: { p_area?: string; p_city?: string; p_ids?: string[] }
        Returns: {
          area: string
          brand_id: string
          brand_name: string
          building: Database["public"]["Enums"]["cafe_building"]
          cafes_in_area: number
          check_ins_last_hour: number
          city: string
          days_since_joined: number
          events: Json
          has_card: boolean
          hours: Json
          hours_confirmed: boolean
          id: string
          is_new: boolean
          is_popular: boolean
          lat: number
          lon: number
          name: string
          paint: Database["public"]["Enums"]["cafe_paint"]
          popular_place: number
          punches: number
          rank_in_area: number
          rank_in_city: number
          rating: number
          reviews: number
          reward_ready: boolean
          reward_text: string
          short_name: string
          slots: number
          visits_30_days: number
        }[]
      }
      explore_map: { Args: { p_area?: string; p_city?: string }; Returns: Json }
      finish_chat_photo: {
        Args: { p_height: number; p_photo_id: string; p_width: number }
        Returns: boolean
      }
      finish_community_picture: { Args: { p_path: string }; Returns: boolean }
      finish_payment_proof: {
        Args: { p_path: string; p_payment_id: string }
        Returns: boolean
      }
      finish_sign_up: {
        Args: { p_adult: boolean; p_name?: string; p_version: string }
        Returns: Json
      }
      follow_community: { Args: { p_community_id: string }; Returns: Json }
      friend_chat: { Args: { p_person_id: string }; Returns: Json }
      friends_at_cafes: { Args: never; Returns: Json }
      going_count: {
        Args: { "": Database["public"]["Tables"]["events"]["Row"] }
        Returns: {
          error: true
        } & "the function public.going_count with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      hangout_page: { Args: { p_hangout_id: string }; Returns: Json }
      hangout_requests: { Args: { p_hangout_id: string }; Returns: Json }
      hangouts_near: { Args: never; Returns: Json }
      hide_person: { Args: { p_person_id: string }; Returns: undefined }
      hide_review_author: { Args: { p_review_id: string }; Returns: undefined }
      is_admin: { Args: never; Returns: boolean }
      is_owner_at: { Args: { p_cafe_id: string }; Returns: boolean }
      is_staff_at: { Args: { p_cafe_id: string }; Returns: boolean }
      is_test_database: { Args: never; Returns: boolean }
      is_verification_reviewer: { Args: never; Returns: boolean }
      lapse_event_requests: { Args: never; Returns: number }
      leave_cafe: { Args: { p_id?: string }; Returns: Json }
      leave_community: { Args: { p_community_id: string }; Returns: Json }
      leave_hangout: { Args: { p_hangout_id: string }; Returns: Json }
      leave_sign_up: { Args: never; Returns: boolean }
      look_at_friend_code: { Args: { p_code: string }; Returns: Json }
      make_counter_code: { Args: { p_cafe_id: string }; Returns: Json }
      mark_all_notifications_read: { Args: never; Returns: undefined }
      mark_chat_read: {
        Args: { p_chat_id: string; p_seq: number }
        Returns: number
      }
      mark_notice_asked: { Args: never; Returns: undefined }
      mark_notification_read: { Args: { p_id: number }; Returns: undefined }
      mark_photo_asked: { Args: never; Returns: undefined }
      mark_refunded: { Args: { p_payment_id: string }; Returns: Json }
      mark_season_result_seen: {
        Args: { p_city: string; p_season: string }
        Returns: boolean
      }
      may_set_prices: { Args: never; Returns: boolean }
      meeting_access: { Args: never; Returns: Json }
      member_count: {
        Args: { "": Database["public"]["Tables"]["communities"]["Row"] }
        Returns: {
          error: true
        } & "the function public.member_count with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      mute_chat: {
        Args: { p_chat_id: string; p_muted: boolean }
        Returns: undefined
      }
      my_badge_count: { Args: never; Returns: number }
      my_blocked_people: { Args: never; Returns: Json }
      my_card_asks: { Args: never; Returns: string[] }
      my_challenge_cafes: {
        Args: { p_city: string }
        Returns: {
          cafe_id: string
          challenge_id: string
          short_title: string
          steps_left: number
        }[]
      }
      my_challenges: { Args: { p_city: string }; Returns: Json }
      my_chats: { Args: never; Returns: Json }
      my_check_in: { Args: never; Returns: Json }
      my_community_request: { Args: never; Returns: Json }
      my_data: { Args: never; Returns: Json }
      my_events: { Args: never; Returns: Json }
      my_friend_code: { Args: never; Returns: Json }
      my_friends: { Args: never; Returns: Json }
      my_hangouts: { Args: never; Returns: Json }
      my_home: { Args: never; Returns: Json }
      my_owner_pin_is_set: { Args: { p_cafe_id: string }; Returns: boolean }
      my_page: { Args: never; Returns: Json }
      my_past_seasons: { Args: { p_city: string }; Returns: Json }
      my_payment: { Args: { p_event_id: string }; Returns: Json }
      my_payments: { Args: never; Returns: Json }
      my_punch_shares: { Args: { p_brand_id?: string }; Returns: Json }
      my_reward_digits: {
        Args: { p_device_id: string; p_reward_id: string }
        Returns: Json
      }
      my_rsvps: {
        Args: never
        Returns: {
          event_id: string
          queue_position: number
          status: string
        }[]
      }
      my_settings: { Args: never; Returns: Json }
      my_shareable_orders: { Args: never; Returns: Json }
      my_sign_up: { Args: never; Returns: Json }
      my_verification: { Args: never; Returns: Json }
      my_visit_baristas: {
        Args: never
        Returns: {
          given_by: string
          undone_by: string
          visit_id: string
        }[]
      }
      notice_ask_due: { Args: never; Returns: boolean }
      open_verification_video: { Args: { p_try_id: string }; Returns: Json }
      order_page_photos: { Args: { p_photo_ids: string[] }; Returns: Json }
      organiser_events: { Args: { p_community_id: string }; Returns: Json }
      owner_answer_event: {
        Args: { p_accept: boolean; p_event_id: string; p_reason?: string }
        Returns: Json
      }
      owner_cafe: { Args: { p_cafe_id: string }; Returns: Json }
      owner_cafes: {
        Args: never
        Returns: {
          id: string
          name: string
        }[]
      }
      owner_delete_reply: { Args: { p_review_id: string }; Returns: undefined }
      owner_event_perk: { Args: { p_event_id: string }; Returns: string }
      owner_event_request: { Args: { p_event_id: string }; Returns: Json }
      owner_event_requests: { Args: { p_cafe_id: string }; Returns: Json }
      owner_event_run: { Args: { p_event_id: string }; Returns: string[] }
      owner_look: { Args: { p_cafe_id: string }; Returns: Json }
      owner_reply_review: {
        Args: { p_review_id: string; p_text: string }
        Returns: Json
      }
      owner_report_review: {
        Args: { p_note?: string; p_reason: string; p_review_id: string }
        Returns: Json
      }
      owner_review: { Args: { p_review_id: string }; Returns: Json }
      owner_reviews: {
        Args: {
          p_cafe_id: string
          p_filter?: string
          p_limit?: number
          p_offset?: number
        }
        Returns: Json
      }
      owner_save_look: {
        Args: {
          p_building: Database["public"]["Enums"]["cafe_building"]
          p_cafe_id: string
          p_paint: Database["public"]["Enums"]["cafe_paint"]
        }
        Returns: Json
      }
      owner_set_event_perk: {
        Args: { p_event_id: string; p_perk: string }
        Returns: string
      }
      payments_to_answer: { Args: never; Returns: Json }
      perk: {
        Args: { "": Database["public"]["Tables"]["events"]["Row"] }
        Returns: {
          error: true
        } & "the function public.perk with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      person_page: { Args: { p_person_id: string }; Returns: Json }
      places_left: {
        Args: { "": Database["public"]["Tables"]["events"]["Row"] }
        Returns: {
          error: true
        } & "the function public.places_left with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      post_announcement: {
        Args: { p_community_id: string; p_event_id?: string; p_text: string }
        Returns: Json
      }
      post_event: {
        Args: {
          p_approval?: boolean
          p_audience?: string
          p_cafe_id: string
          p_capacity: number
          p_community_id: string
          p_description?: string
          p_ends_at: string
          p_id: string
          p_note?: string
          p_price?: Json
          p_repeat?: string
          p_starts_at: string
          p_title: string
          p_walk_ins?: boolean
        }
        Returns: Json
      }
      post_review: {
        Args: {
          p_atmosphere?: number
          p_cafe_id: string
          p_coffee?: number
          p_service?: number
          p_stars: number
          p_tags?: string[]
          p_text?: string
        }
        Returns: Json
      }
      propose_event: {
        Args: {
          p_approval?: boolean
          p_audience?: string
          p_cafe_id: string
          p_capacity: number
          p_community_id: string
          p_description?: string
          p_ends_at: string
          p_note?: string
          p_repeat?: string
          p_starts_at: string
          p_title: string
          p_walk_ins?: boolean
        }
        Returns: Json
      }
      pushes_to_check: { Args: { p_limit?: number }; Returns: Json }
      ranked_cafes: {
        Args: { p_area?: string; p_city?: string }
        Returns: Json
      }
      react_to_chat_message: {
        Args: { p_message_id: string; p_reaction: string }
        Returns: Json
      }
      register_counter_device: {
        Args: { p_cafe_id: string }
        Returns: {
          counter_device_id: string
          counter_secret: string
        }[]
      }
      register_device: {
        Args: { p_platform: Database["public"]["Enums"]["device_platform"] }
        Returns: {
          device_id: string
          totp_secret: string
        }[]
      }
      register_device_on_sign_in: {
        Args: { p_platform: Database["public"]["Enums"]["device_platform"] }
        Returns: {
          device_id: string
          totp_secret: string
        }[]
      }
      remove_friend: { Args: { p_person_id: string }; Returns: undefined }
      remove_from_hangout: {
        Args: { p_hangout_id: string; p_person_id: string }
        Returns: Json
      }
      remove_page_photo: { Args: { p_photo_id: string }; Returns: Json }
      remove_page_prompt: { Args: { p_prompt: string }; Returns: Json }
      report_chat_message: {
        Args: { p_message_id: string; p_note?: string; p_reason: string }
        Returns: Json
      }
      report_community: {
        Args: { p_community_id: string; p_note?: string; p_reason: string }
        Returns: Json
      }
      report_event: {
        Args: { p_event_id: string; p_note?: string; p_reason: string }
        Returns: Json
      }
      report_from_hangout: {
        Args: {
          p_hangout_id: string
          p_note?: string
          p_person_id: string
          p_reason: string
        }
        Returns: Json
      }
      report_hangout: {
        Args: { p_hangout_id: string; p_note?: string; p_reason: string }
        Returns: Json
      }
      report_page_photo: {
        Args: { p_note?: string; p_photo_id: string; p_reason: string }
        Returns: Json
      }
      report_payment: {
        Args: { p_note?: string; p_payment_id: string; p_problem: string }
        Returns: Json
      }
      report_person: {
        Args: { p_note?: string; p_person_id: string; p_reason: string }
        Returns: Json
      }
      report_pushes: {
        Args: { p_results: Json; p_run: string }
        Returns: number
      }
      report_review: {
        Args: { p_note?: string; p_reason: string; p_review_id: string }
        Returns: Json
      }
      review_draft: { Args: { p_cafe_id: string }; Returns: Json }
      review_to_report: { Args: { p_review_id: string }; Returns: Json }
      revoke_counter_device: {
        Args: { p_counter_device_id: string }
        Returns: undefined
      }
      revoke_device: { Args: { p_device_id: string }; Returns: undefined }
      role_link: { Args: { p_code: string }; Returns: Json }
      rsvp_cancel: { Args: { p_event_id: string }; Returns: Json }
      rsvp_going: { Args: { p_event_id: string }; Returns: Json }
      save_community_page: {
        Args: {
          p_about?: string
          p_community_id: string
          p_had?: string[]
          p_kind?: string
          p_mark?: string
          p_photos?: string[]
          p_whatsapp?: string
        }
        Returns: Json
      }
      search_cafes: {
        Args: { p_city?: string; p_query: string }
        Returns: Json
      }
      season_board: {
        Args: { p_city: string; p_season?: string }
        Returns: Json
      }
      season_result_to_open: { Args: { p_city: string }; Returns: string }
      send_chat_message: {
        Args: {
          p_chat_id: string
          p_client_id: string
          p_photo_id?: string
          p_reply_to?: string
          p_text?: string
        }
        Returns: Json
      }
      send_verification: {
        Args: { p_seconds: number; p_try_id: string; p_woman: boolean }
        Returns: Json
      }
      set_challenge_active: {
        Args: { p_active: boolean; p_challenge_id: string }
        Returns: undefined
      }
      set_chat_open: {
        Args: { p_chat_id: string; p_open: boolean }
        Returns: undefined
      }
      set_community_alerts: {
        Args: {
          p_announcements?: boolean
          p_community_id: string
          p_events?: boolean
        }
        Returns: Json
      }
      set_event_price: {
        Args: {
          p_account_name: string
          p_account_number: string
          p_bank?: string
          p_event_id: string
          p_method: string
          p_price: number
          p_refund_rule: string
          p_refund_text: string
          p_whole_run?: boolean
        }
        Returns: Json
      }
      set_hidden_from_boards: { Args: { p_hidden: boolean }; Returns: boolean }
      set_home_area: { Args: { p_area: string }; Returns: undefined }
      set_notice_switch: {
        Args: { p_on: boolean; p_switch: string }
        Returns: undefined
      }
      set_page_prompt: {
        Args: { p_answer: string; p_prompt: string }
        Returns: Json
      }
      set_page_visibility: { Args: { p_visibility: string }; Returns: Json }
      set_push_token: {
        Args: { p_device_id: string; p_token: string }
        Returns: undefined
      }
      set_show_read: { Args: { p_on: boolean }; Returns: undefined }
      set_staff_pin: {
        Args: { p_cafe_staff_id: string; p_pin: string }
        Returns: undefined
      }
      share_check_in: {
        Args: { p_answer: number; p_id: string; p_share: boolean }
        Returns: Json
      }
      share_options: { Args: { p_visit_id: string }; Returns: Json }
      share_preview: {
        Args: { p_shares: Json; p_visit_id: string }
        Returns: Json
      }
      share_punches: {
        Args: {
          p_loses: string[]
          p_request_id: string
          p_shares: Json
          p_visit_id: string
        }
        Returns: Json
      }
      sign_in_options: { Args: never; Returns: Json }
      staff_add_customer: {
        Args: {
          p_drinks: number
          p_phone: string
          p_request_id: string
          p_shift_token: string
        }
        Returns: Json
      }
      staff_add_customer_check: {
        Args: {
          p_drinks: number
          p_phone: string
          p_request_id: string
          p_shift_token: string
        }
        Returns: Json
      }
      staff_add_customer_invited: {
        Args: { p_channel: string; p_sent: boolean; p_visit_id: string }
        Returns: Json
      }
      staff_cafe_ids: { Args: never; Returns: string[] }
      staff_pin_status: {
        Args: { p_cafe_id: string }
        Returns: {
          cafe_staff_id: string
          pin_set_at: string
        }[]
      }
      staff_record_visit:
        | {
            Args: { p_drinks: number; p_payload: string; p_shift_token: string }
            Returns: Json
          }
        | {
            Args: {
              p_drinks: number
              p_event_id: string
              p_payload: string
              p_shift_token: string
            }
            Returns: Json
          }
      staff_redeem_reward: {
        Args: { p_payload: string; p_reward_id: string; p_shift_token: string }
        Returns: Json
      }
      staff_scan: {
        Args: { p_payload: string; p_shift_token: string }
        Returns: Json
      }
      staff_scan_digits: {
        Args: { p_digits: string; p_shift_token: string }
        Returns: Json
      }
      staff_undo_visit: {
        Args: { p_shift_token: string; p_visit_id: string }
        Returns: Json
      }
      start_chat_photo: { Args: never; Returns: Json }
      start_community_picture: {
        Args: { p_community_id: string; p_kind: string }
        Returns: Json
      }
      start_hangout: {
        Args: {
          p_cafe_id?: string
          p_lat?: number
          p_lon?: number
          p_people: number
          p_place?: string
          p_starts_at: string
          p_title: string
          p_women_only?: boolean
        }
        Returns: Json
      }
      start_hangout_now: {
        Args: {
          p_check_in_id: string
          p_id: string
          p_people: number
          p_title: string
          p_women_only: boolean
        }
        Returns: Json
      }
      start_payment_proof: { Args: { p_event_id: string }; Returns: Json }
      start_verification: { Args: never; Returns: Json }
      submit_community_request: {
        Args: {
          p_about: string
          p_kind: string
          p_link: string
          p_name: string
          p_often: string
          p_people: string
        }
        Returns: Json
      }
      take_back_verification: {
        Args: { p_note: string; p_person_id: string }
        Returns: undefined
      }
      team_add_organiser: {
        Args: {
          p_community_id: string
          p_display_name: string
          p_phone: string
          p_role: Database["public"]["Enums"]["community_role"]
        }
        Returns: undefined
      }
      team_allow_community_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      team_allow_paid_events: {
        Args: { p_allowed: boolean; p_note: string; p_person_id: string }
        Returns: undefined
      }
      team_answer_community_reports: {
        Args: { p_answer: string; p_note?: string; p_report_ids: string[] }
        Returns: number
      }
      team_answer_flag: {
        Args: { p_answer: string; p_flag_id: string; p_note?: string }
        Returns: undefined
      }
      team_answer_missing_cafe: {
        Args: { p_answer: string; p_cafe_id?: string; p_key: string }
        Returns: undefined
      }
      team_approve_community_request: {
        Args: {
          p_about: string
          p_area: string
          p_display_name: string
          p_kind: string
          p_often: string
          p_request_id: string
          p_slug: string
          p_tag: string
          p_whatsapp: string
        }
        Returns: string
      }
      team_area_groups: { Args: { p_city?: string }; Returns: Json }
      team_ban_person: {
        Args: { p_person_id: string; p_reason: string; p_report_ids?: string[] }
        Returns: undefined
      }
      team_bans: { Args: never; Returns: Json }
      team_cafes: {
        Args: {
          p_card?: boolean
          p_limit?: number
          p_offset?: number
          p_search?: string
        }
        Returns: Json
      }
      team_cancel_event: {
        Args: { p_event_id: string; p_reason: string; p_whole_run?: boolean }
        Returns: Json
      }
      team_card_asks: {
        Args: { p_cafe_ids?: string[]; p_limit?: number; p_offset?: number }
        Returns: Json
      }
      team_challenges: { Args: never; Returns: Json }
      team_clear_page_prompt: {
        Args: {
          p_person_id: string
          p_prompt: string
          p_reason: string
          p_report_ids?: string[]
        }
        Returns: undefined
      }
      team_close_report: { Args: { p_report_id: string }; Returns: Json }
      team_community_pictures: {
        Args: { p_community_id: string }
        Returns: Json
      }
      team_community_requests: { Args: never; Returns: Json }
      team_decline_community_request: {
        Args: {
          p_broke_rules?: boolean
          p_reason: string
          p_request_id: string
        }
        Returns: undefined
      }
      team_deleted_accounts: { Args: { p_search?: string }; Returns: Json }
      team_dismiss_people_reports: {
        Args: { p_report_ids: string[] }
        Returns: number
      }
      team_dismiss_reports: {
        Args: { p_report_ids: string[] }
        Returns: number
      }
      team_end_hangout: {
        Args: {
          p_hangout_id: string
          p_reason: string
          p_report_ids?: string[]
        }
        Returns: undefined
      }
      team_event: { Args: { p_event_id: string }; Returns: Json }
      team_events: {
        Args: { p_offset?: number; p_query?: string; p_without_card?: boolean }
        Returns: Json
      }
      team_flags: { Args: never; Returns: Json }
      team_general_hours: { Args: never; Returns: Json }
      team_give_card: {
        Args: {
          p_brand_id?: string
          p_brand_name?: string
          p_cafe_ids: string[]
          p_card_slots?: number
          p_reward_text?: string
        }
        Returns: Json
      }
      team_hide_community: { Args: { p_community_id: string }; Returns: number }
      team_lift_ban: { Args: { p_person_id: string }; Returns: undefined }
      team_lift_paid_stop: {
        Args: { p_note: string; p_person_id: string }
        Returns: undefined
      }
      team_lift_suspension: {
        Args: { p_person_id: string }
        Returns: undefined
      }
      team_make_role_link: {
        Args: {
          p_cafe_id?: string
          p_community_id?: string
          p_name: string
          p_role: string
          p_staff_id?: string
        }
        Returns: Json
      }
      team_missing_cafes: { Args: never; Returns: Json }
      team_open_chat_report: { Args: { p_report_id: string }; Returns: Json }
      team_paid_organisers: { Args: { p_search?: string }; Returns: Json }
      team_paid_stops: { Args: never; Returns: Json }
      team_payment: { Args: { p_payment_id: string }; Returns: Json }
      team_people_reports: { Args: never; Returns: Json }
      team_put_back_account: { Args: { p_archive_id: string }; Returns: Json }
      team_remove_chat_message: {
        Args: {
          p_message_id: string
          p_reason: string
          p_report_ids?: string[]
        }
        Returns: undefined
      }
      team_remove_community_picture: {
        Args: { p_path: string; p_reason: string }
        Returns: undefined
      }
      team_remove_member: { Args: { p_person_id: string }; Returns: undefined }
      team_remove_organiser: {
        Args: { p_community_id: string; p_last_ok: boolean; p_user_id: string }
        Returns: undefined
      }
      team_remove_page_photo: {
        Args: { p_photo_id: string; p_reason: string; p_report_ids?: string[] }
        Returns: undefined
      }
      team_remove_review: { Args: { p_review_id: string }; Returns: Json }
      team_remove_reviewer: {
        Args: { p_person_id: string }
        Returns: undefined
      }
      team_review_reports: { Args: never; Returns: Json }
      team_role_links: {
        Args: { p_cafe_id?: string; p_community_id?: string }
        Returns: Json
      }
      team_roles: { Args: never; Returns: Json }
      team_set_area_group: {
        Args: { p_area: string; p_city?: string; p_group: string }
        Returns: undefined
      }
      team_set_general_hours: { Args: { p_hours: Json }; Returns: undefined }
      team_show_community: {
        Args: { p_community_id: string }
        Returns: undefined
      }
      team_suspend_person: {
        Args: { p_person_id: string; p_reason: string; p_report_ids?: string[] }
        Returns: undefined
      }
      team_withdraw_role_link: {
        Args: { p_link_id: string }
        Returns: undefined
      }
      tell_missing_cafe: {
        Args: { p_area?: string; p_name: string }
        Returns: undefined
      }
      test_set_my_verification: {
        Args: { p_state: string; p_woman?: boolean }
        Returns: Json
      }
      unblock_person: { Args: { p_person_id: string }; Returns: undefined }
      unhide_person: { Args: { p_person_id: string }; Returns: undefined }
      use_counter_code: { Args: { p_code: string }; Returns: Json }
      use_role_link: { Args: { p_code: string }; Returns: Json }
      verification_files_checked: {
        Args: { p_error?: string; p_ids: number[] }
        Returns: number
      }
      verification_files_to_delete: { Args: never; Returns: Json }
      verification_numbers: { Args: never; Returns: Json }
      verification_people: { Args: { p_search?: string }; Returns: Json }
      verification_queue: { Args: { p_woman?: boolean }; Returns: Json }
      verification_request: { Args: { p_try_id: string }; Returns: Json }
      walk_in: { Args: { p_event_id: string }; Returns: Json }
      withdraw_community_request: { Args: never; Returns: undefined }
      withdraw_hangout_request: {
        Args: { p_hangout_id: string }
        Returns: Json
      }
    }
    Enums: {
      cafe_building:
        | "cornerShop"
        | "kiosk"
        | "cottage"
        | "pavementCafe"
        | "gardenCafe"
        | "roofTerrace"
        | "roundCafe"
        | "coffeeVan"
      cafe_paint: "brick" | "mustard" | "olive" | "bottle" | "denim" | "cream"
      cafe_status: "draft" | "live" | "paused"
      community_role: "organiser" | "co-host"
      device_platform: "android" | "ios"
      event_status:
        | "requested"
        | "confirmed"
        | "declined"
        | "lapsed"
        | "cancelled"
        | "done"
      rsvp_status:
        | "going"
        | "cancelled"
        | "waitlist"
        | "pending"
        | "declined"
        | "held"
      staff_role: "owner" | "barista"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      cafe_building: [
        "cornerShop",
        "kiosk",
        "cottage",
        "pavementCafe",
        "gardenCafe",
        "roofTerrace",
        "roundCafe",
        "coffeeVan",
      ],
      cafe_paint: ["brick", "mustard", "olive", "bottle", "denim", "cream"],
      cafe_status: ["draft", "live", "paused"],
      community_role: ["organiser", "co-host"],
      device_platform: ["android", "ios"],
      event_status: [
        "requested",
        "confirmed",
        "declined",
        "lapsed",
        "cancelled",
        "done",
      ],
      rsvp_status: [
        "going",
        "cancelled",
        "waitlist",
        "pending",
        "declined",
        "held",
      ],
      staff_role: ["owner", "barista"],
    },
  },
} as const

