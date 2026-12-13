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
          brand_id: string
          city: string
          created_at: string
          hours: Json
          id: string
          location: unknown
          name: string
          photos: string[]
          status: Database["public"]["Enums"]["cafe_status"]
        }
        Insert: {
          address?: string | null
          area: string
          brand_id: string
          city?: string
          created_at?: string
          hours?: Json
          id?: string
          location: unknown
          name: string
          photos?: string[]
          status?: Database["public"]["Enums"]["cafe_status"]
        }
        Update: {
          address?: string | null
          area?: string
          brand_id?: string
          city?: string
          created_at?: string
          hours?: Json
          id?: string
          location?: unknown
          name?: string
          photos?: string[]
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
      users: {
        Row: {
          created_at: string
          display_name: string | null
          hidden_from_boards: boolean
          id: string
          phone: string | null
          show_name: boolean
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          hidden_from_boards?: boolean
          id: string
          phone?: string | null
          show_name?: boolean
        }
        Update: {
          created_at?: string
          display_name?: string | null
          hidden_from_boards?: boolean
          id?: string
          phone?: string | null
          show_name?: boolean
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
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
      is_admin: { Args: never; Returns: boolean }
      is_owner_at: { Args: { p_cafe_id: string }; Returns: boolean }
      is_staff_at: { Args: { p_cafe_id: string }; Returns: boolean }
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
      revoke_counter_device: {
        Args: { p_counter_device_id: string }
        Returns: undefined
      }
      revoke_device: { Args: { p_device_id: string }; Returns: undefined }
      set_staff_pin: {
        Args: { p_cafe_staff_id: string; p_pin: string }
        Returns: undefined
      }
      staff_cafe_ids: { Args: never; Returns: string[] }
      staff_pin_status: {
        Args: { p_cafe_id: string }
        Returns: {
          cafe_staff_id: string
          pin_set_at: string
        }[]
      }
    }
    Enums: {
      cafe_status: "draft" | "live" | "paused"
      device_platform: "android" | "ios"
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
      cafe_status: ["draft", "live", "paused"],
      device_platform: ["android", "ios"],
      staff_role: ["owner", "barista"],
    },
  },
} as const

