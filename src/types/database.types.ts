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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      billing_events: {
        Row: {
          event_type: string
          external_event_id: string
          id: string
          payload: Json
          processed_at: string | null
          provider: Database["public"]["Enums"]["billing_provider"]
          user_id: string | null
        }
        Insert: {
          event_type: string
          external_event_id: string
          id?: string
          payload: Json
          processed_at?: string | null
          provider: Database["public"]["Enums"]["billing_provider"]
          user_id?: string | null
        }
        Update: {
          event_type?: string
          external_event_id?: string
          id?: string
          payload?: Json
          processed_at?: string | null
          provider?: Database["public"]["Enums"]["billing_provider"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_dump_items: {
        Row: {
          action_status: Database["public"]["Enums"]["brain_dump_action_status"]
          brain_dump_id: string
          classification: Database["public"]["Enums"]["brain_dump_classification"]
          content: string
          created_at: string | null
          id: string
          linked_entity_id: string | null
          linked_entity_type:
            | Database["public"]["Enums"]["linked_entity_type"]
            | null
          reasoning: string | null
          sort_order: number
          suggest_reminder_at: string | null
          suggested_goal_id: string | null
          suggested_title: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          action_status?: Database["public"]["Enums"]["brain_dump_action_status"]
          brain_dump_id: string
          classification: Database["public"]["Enums"]["brain_dump_classification"]
          content: string
          created_at?: string | null
          id?: string
          linked_entity_id?: string | null
          linked_entity_type?:
            | Database["public"]["Enums"]["linked_entity_type"]
            | null
          reasoning?: string | null
          sort_order?: number
          suggest_reminder_at?: string | null
          suggested_goal_id?: string | null
          suggested_title?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          action_status?: Database["public"]["Enums"]["brain_dump_action_status"]
          brain_dump_id?: string
          classification?: Database["public"]["Enums"]["brain_dump_classification"]
          content?: string
          created_at?: string | null
          id?: string
          linked_entity_id?: string | null
          linked_entity_type?:
            | Database["public"]["Enums"]["linked_entity_type"]
            | null
          reasoning?: string | null
          sort_order?: number
          suggest_reminder_at?: string | null
          suggested_goal_id?: string | null
          suggested_title?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_dump_items_brain_dump_id_fkey"
            columns: ["brain_dump_id"]
            isOneToOne: false
            referencedRelation: "brain_dumps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brain_dump_items_suggested_goal_id_fkey"
            columns: ["suggested_goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brain_dump_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_dumps: {
        Row: {
          classification_error: string | null
          classification_status:
            | Database["public"]["Enums"]["brain_dump_classification_status"]
            | null
          created_at: string | null
          id: string
          raw_content: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          classification_error?: string | null
          classification_status?:
            | Database["public"]["Enums"]["brain_dump_classification_status"]
            | null
          created_at?: string | null
          id?: string
          raw_content: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          classification_error?: string | null
          classification_status?:
            | Database["public"]["Enums"]["brain_dump_classification_status"]
            | null
          created_at?: string | null
          id?: string
          raw_content?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_dumps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          created_at: string | null
          description: string | null
          end_at: string
          event_type: Database["public"]["Enums"]["calendar_event_type"] | null
          external_id: string | null
          id: string
          is_all_day: boolean | null
          location: string | null
          start_at: string
          title: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          end_at: string
          event_type?: Database["public"]["Enums"]["calendar_event_type"] | null
          external_id?: string | null
          id?: string
          is_all_day?: boolean | null
          location?: string | null
          start_at: string
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          end_at?: string
          event_type?: Database["public"]["Enums"]["calendar_event_type"] | null
          external_id?: string | null
          id?: string
          is_all_day?: boolean | null
          location?: string | null
          start_at?: string
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_agent_outputs: {
        Row: {
          created_at: string
          id: string
          local_date: string
          payload: Json
          slot: Database["public"]["Enums"]["agent_output_slot"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          local_date: string
          payload?: Json
          slot: Database["public"]["Enums"]["agent_output_slot"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          local_date?: string
          payload?: Json
          slot?: Database["public"]["Enums"]["agent_output_slot"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_agent_outputs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_request_votes: {
        Row: {
          created_at: string | null
          feature_request_id: string
          id: string
          user_id: string
          vote: Database["public"]["Enums"]["feature_vote_value"]
        }
        Insert: {
          created_at?: string | null
          feature_request_id: string
          id?: string
          user_id: string
          vote: Database["public"]["Enums"]["feature_vote_value"]
        }
        Update: {
          created_at?: string | null
          feature_request_id?: string
          id?: string
          user_id?: string
          vote?: Database["public"]["Enums"]["feature_vote_value"]
        }
        Relationships: [
          {
            foreignKeyName: "feature_request_votes_feature_request_id_fkey"
            columns: ["feature_request_id"]
            isOneToOne: false
            referencedRelation: "feature_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_request_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_requests: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          status: Database["public"]["Enums"]["feature_request_status"]
          title: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          status?: Database["public"]["Enums"]["feature_request_status"]
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          status?: Database["public"]["Enums"]["feature_request_status"]
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_flexible: boolean | null
          life_area_id: string | null
          priority: number
          progress: number | null
          status: Database["public"]["Enums"]["goal_status"] | null
          target_date: string | null
          title: string
          updated_at: string | null
          user_id: string
          why: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_flexible?: boolean | null
          life_area_id?: string | null
          priority?: number
          progress?: number | null
          status?: Database["public"]["Enums"]["goal_status"] | null
          target_date?: string | null
          title: string
          updated_at?: string | null
          user_id: string
          why?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_flexible?: boolean | null
          life_area_id?: string | null
          priority?: number
          progress?: number | null
          status?: Database["public"]["Enums"]["goal_status"] | null
          target_date?: string | null
          title?: string
          updated_at?: string | null
          user_id?: string
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "goals_life_area_id_fkey"
            columns: ["life_area_id"]
            isOneToOne: false
            referencedRelation: "life_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_columns: {
        Row: {
          created_at: string | null
          display_order: number
          id: string
          name: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          display_order?: number
          id?: string
          name: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          display_order?: number
          id?: string
          name?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "idea_columns_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ideas: {
        Row: {
          column_id: string | null
          created_at: string | null
          description: string | null
          id: string
          life_area_id: string | null
          promoted_goal_id: string | null
          promoted_task_id: string | null
          source: Database["public"]["Enums"]["idea_source"]
          source_brain_dump_item_id: string | null
          status: Database["public"]["Enums"]["idea_status"]
          title: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          column_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          life_area_id?: string | null
          promoted_goal_id?: string | null
          promoted_task_id?: string | null
          source?: Database["public"]["Enums"]["idea_source"]
          source_brain_dump_item_id?: string | null
          status?: Database["public"]["Enums"]["idea_status"]
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          column_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          life_area_id?: string | null
          promoted_goal_id?: string | null
          promoted_task_id?: string | null
          source?: Database["public"]["Enums"]["idea_source"]
          source_brain_dump_item_id?: string | null
          status?: Database["public"]["Enums"]["idea_status"]
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ideas_column_id_fkey"
            columns: ["column_id"]
            isOneToOne: false
            referencedRelation: "idea_columns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideas_life_area_id_fkey"
            columns: ["life_area_id"]
            isOneToOne: false
            referencedRelation: "life_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideas_promoted_goal_id_fkey"
            columns: ["promoted_goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideas_promoted_task_id_fkey"
            columns: ["promoted_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideas_source_brain_dump_item_id_fkey"
            columns: ["source_brain_dump_item_id"]
            isOneToOne: false
            referencedRelation: "brain_dump_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideas_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          content: string
          created_at: string | null
          id: string
          linked_goal_id: string | null
          linked_schedule_item_id: string | null
          mood: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          linked_goal_id?: string | null
          linked_schedule_item_id?: string | null
          mood?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          linked_goal_id?: string | null
          linked_schedule_item_id?: string | null
          mood?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_linked_goal_id_fkey"
            columns: ["linked_goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_linked_schedule_item_id_fkey"
            columns: ["linked_schedule_item_id"]
            isOneToOne: false
            referencedRelation: "schedule_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learned_preferences: {
        Row: {
          active: boolean | null
          category: Database["public"]["Enums"]["preference_category"]
          confidence: number | null
          created_at: string | null
          id: string
          insight: string
          source: Database["public"]["Enums"]["preference_source"]
          source_event_id: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          active?: boolean | null
          category: Database["public"]["Enums"]["preference_category"]
          confidence?: number | null
          created_at?: string | null
          id?: string
          insight: string
          source: Database["public"]["Enums"]["preference_source"]
          source_event_id?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          active?: boolean | null
          category?: Database["public"]["Enums"]["preference_category"]
          confidence?: number | null
          created_at?: string | null
          id?: string
          insight?: string
          source?: Database["public"]["Enums"]["preference_source"]
          source_event_id?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learned_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      life_areas: {
        Row: {
          color: string | null
          created_at: string | null
          icon: string | null
          id: string
          name: string
          user_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string | null
          icon?: string | null
          id?: string
          name: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          icon?: string | null
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_areas_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      milestones: {
        Row: {
          completed_at: string | null
          created_at: string | null
          deadline: string | null
          description: string | null
          display_order: number | null
          estimated_hours: number | null
          goal_id: string
          id: string
          is_flexible: boolean | null
          status: Database["public"]["Enums"]["milestone_status"] | null
          title: string
          updated_at: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string | null
          display_order?: number | null
          estimated_hours?: number | null
          goal_id: string
          id?: string
          is_flexible?: boolean | null
          status?: Database["public"]["Enums"]["milestone_status"] | null
          title: string
          updated_at?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string | null
          display_order?: number | null
          estimated_hours?: number | null
          goal_id?: string
          id?: string
          is_flexible?: boolean | null
          status?: Database["public"]["Enums"]["milestone_status"] | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "milestones_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string | null
          enabled: boolean | null
          id: string
          trigger_type: Database["public"]["Enums"]["notification_trigger"]
          updated_at: string | null
          user_id: string
        }
        Insert: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at?: string | null
          enabled?: boolean | null
          id?: string
          trigger_type: Database["public"]["Enums"]["notification_trigger"]
          updated_at?: string | null
          user_id: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string | null
          enabled?: boolean | null
          id?: string
          trigger_type?: Database["public"]["Enums"]["notification_trigger"]
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_connections: {
        Row: {
          access_token: string | null
          created_at: string | null
          expires_at: string | null
          id: string
          last_sync_at: string | null
          last_sync_error: string | null
          metadata: Json | null
          needs_reauth: boolean | null
          provider: Database["public"]["Enums"]["oauth_provider"]
          refresh_token: string | null
          scope: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          access_token?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          last_sync_at?: string | null
          last_sync_error?: string | null
          metadata?: Json | null
          needs_reauth?: boolean | null
          provider: Database["public"]["Enums"]["oauth_provider"]
          refresh_token?: string | null
          scope?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          last_sync_at?: string | null
          last_sync_error?: string | null
          metadata?: Json | null
          needs_reauth?: boolean | null
          provider?: Database["public"]["Enums"]["oauth_provider"]
          refresh_token?: string | null
          scope?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_runs: {
        Row: {
          created_at: string | null
          id: string
          summary: string | null
          trigger: Database["public"]["Enums"]["planning_trigger"]
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          summary?: string | null
          trigger: Database["public"]["Enums"]["planning_trigger"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          summary?: string | null
          trigger?: Database["public"]["Enums"]["planning_trigger"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "planning_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          comment: string | null
          created_at: string | null
          id: string
          rating: number
          updated_at: string | null
          user_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string | null
          id?: string
          rating: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string | null
          id?: string
          rating?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          ai_credits_period: string | null
          ai_credits_used: number
          billing_customer_id: string | null
          billing_interval: string | null
          billing_price_id: string | null
          billing_provider:
            | Database["public"]["Enums"]["billing_provider"]
            | null
          billing_subscription_id: string | null
          created_at: string | null
          first_name: string
          id: string
          inbox_goal_id: string | null
          last_name: string | null
          locale: string | null
          planning_mode: Database["public"]["Enums"]["planning_horizon"]
          planning_style: Database["public"]["Enums"]["planning_style"] | null
          preferred_work_end: string | null
          preferred_work_start: string | null
          sleep_time: string | null
          subscription_status: string
          subscription_tier: string
          timezone: string | null
          trial_ends_at: string | null
          updated_at: string | null
          wake_up_time: string | null
          weekly_plan_day: number | null
        }
        Insert: {
          ai_credits_period?: string | null
          ai_credits_used?: number
          billing_customer_id?: string | null
          billing_interval?: string | null
          billing_price_id?: string | null
          billing_provider?:
            | Database["public"]["Enums"]["billing_provider"]
            | null
          billing_subscription_id?: string | null
          created_at?: string | null
          first_name: string
          id: string
          inbox_goal_id?: string | null
          last_name?: string | null
          locale?: string | null
          planning_mode?: Database["public"]["Enums"]["planning_horizon"]
          planning_style?: Database["public"]["Enums"]["planning_style"] | null
          preferred_work_end?: string | null
          preferred_work_start?: string | null
          sleep_time?: string | null
          subscription_status?: string
          subscription_tier?: string
          timezone?: string | null
          trial_ends_at?: string | null
          updated_at?: string | null
          wake_up_time?: string | null
          weekly_plan_day?: number | null
        }
        Update: {
          ai_credits_period?: string | null
          ai_credits_used?: number
          billing_customer_id?: string | null
          billing_interval?: string | null
          billing_price_id?: string | null
          billing_provider?:
            | Database["public"]["Enums"]["billing_provider"]
            | null
          billing_subscription_id?: string | null
          created_at?: string | null
          first_name?: string
          id?: string
          inbox_goal_id?: string | null
          last_name?: string | null
          locale?: string | null
          planning_mode?: Database["public"]["Enums"]["planning_horizon"]
          planning_style?: Database["public"]["Enums"]["planning_style"] | null
          preferred_work_end?: string | null
          preferred_work_start?: string | null
          sleep_time?: string | null
          subscription_status?: string
          subscription_tier?: string
          timezone?: string | null
          trial_ends_at?: string | null
          updated_at?: string | null
          wake_up_time?: string | null
          weekly_plan_day?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_inbox_goal_id_fkey"
            columns: ["inbox_goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string | null
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string | null
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          content: string
          created_at: string | null
          created_from: Database["public"]["Enums"]["linked_entity_type"] | null
          external_id: string | null
          id: string
          integration_source:
            | Database["public"]["Enums"]["integration_source"]
            | null
          linked_goal_id: string | null
          recurrence: Database["public"]["Enums"]["recurrence_frequency"] | null
          recurrence_rule: string | null
          remind_at: string | null
          source_brain_dump_id: string | null
          status: Database["public"]["Enums"]["reminder_status"] | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          created_from?:
            | Database["public"]["Enums"]["linked_entity_type"]
            | null
          external_id?: string | null
          id?: string
          integration_source?:
            | Database["public"]["Enums"]["integration_source"]
            | null
          linked_goal_id?: string | null
          recurrence?:
            | Database["public"]["Enums"]["recurrence_frequency"]
            | null
          recurrence_rule?: string | null
          remind_at?: string | null
          source_brain_dump_id?: string | null
          status?: Database["public"]["Enums"]["reminder_status"] | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          created_from?:
            | Database["public"]["Enums"]["linked_entity_type"]
            | null
          external_id?: string | null
          id?: string
          integration_source?:
            | Database["public"]["Enums"]["integration_source"]
            | null
          linked_goal_id?: string | null
          recurrence?:
            | Database["public"]["Enums"]["recurrence_frequency"]
            | null
          recurrence_rule?: string | null
          remind_at?: string | null
          source_brain_dump_id?: string | null
          status?: Database["public"]["Enums"]["reminder_status"] | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_linked_goal_id_fkey"
            columns: ["linked_goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_source_brain_dump_id_fkey"
            columns: ["source_brain_dump_id"]
            isOneToOne: false
            referencedRelation: "brain_dumps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_items: {
        Row: {
          ai_reason: string | null
          calendar_event_id: string | null
          created_at: string | null
          description: string | null
          end_at: string
          google_event_id: string | null
          id: string
          locked: boolean | null
          planning_run_id: string | null
          priority: number | null
          start_at: string
          status: Database["public"]["Enums"]["schedule_item_status"] | null
          task_id: string | null
          title: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          ai_reason?: string | null
          calendar_event_id?: string | null
          created_at?: string | null
          description?: string | null
          end_at: string
          google_event_id?: string | null
          id?: string
          locked?: boolean | null
          planning_run_id?: string | null
          priority?: number | null
          start_at: string
          status?: Database["public"]["Enums"]["schedule_item_status"] | null
          task_id?: string | null
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          ai_reason?: string | null
          calendar_event_id?: string | null
          created_at?: string | null
          description?: string | null
          end_at?: string
          google_event_id?: string | null
          id?: string
          locked?: boolean | null
          planning_run_id?: string | null
          priority?: number | null
          start_at?: string
          status?: Database["public"]["Enums"]["schedule_item_status"] | null
          task_id?: string | null
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_items_calendar_event_id_fkey"
            columns: ["calendar_event_id"]
            isOneToOne: false
            referencedRelation: "calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_items_planning_run_id_fkey"
            columns: ["planning_run_id"]
            isOneToOne: false
            referencedRelation: "planning_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_items_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          completed_at: string | null
          created_at: string | null
          deadline: string | null
          description: string | null
          energy_level: Database["public"]["Enums"]["energy_level"] | null
          estimated_minutes: number | null
          id: string
          importance: number | null
          milestone_id: string
          status: Database["public"]["Enums"]["task_status"] | null
          title: string
          updated_at: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string | null
          energy_level?: Database["public"]["Enums"]["energy_level"] | null
          estimated_minutes?: number | null
          id?: string
          importance?: number | null
          milestone_id: string
          status?: Database["public"]["Enums"]["task_status"] | null
          title: string
          updated_at?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string | null
          energy_level?: Database["public"]["Enums"]["energy_level"] | null
          estimated_minutes?: number | null
          id?: string
          importance?: number | null
          milestone_id?: string
          status?: Database["public"]["Enums"]["task_status"] | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      agent_output_slot: "morning" | "evening" | "night"
      billing_provider: "paddle" | "stripe"
      brain_dump_action_status:
        | "pending"
        | "auto_applied"
        | "confirmed"
        | "dismissed"
        | "failed"
      brain_dump_classification:
        | "goal"
        | "task"
        | "reminder"
        | "journal_entry"
        | "memory"
        | "none"
        | "idea"
      brain_dump_classification_status: "pending" | "completed" | "failed"
      calendar_event_type:
        | "meeting"
        | "class"
        | "appointment"
        | "travel"
        | "personal"
        | "other"
      energy_level: "low" | "medium" | "high"
      feature_request_status: "open" | "reviewing" | "done"
      feature_vote_value: "up" | "down"
      goal_status: "active" | "paused" | "completed" | "archived"
      idea_source: "manual" | "brain_dump"
      idea_status: "saved" | "exploring" | "archived" | "promoted"
      integration_source:
        | "manual"
        | "google_calendar"
        | "notion"
        | "todoist"
        | "trello"
      linked_entity_type:
        | "goal"
        | "milestone"
        | "task"
        | "schedule_item"
        | "reminder"
        | "journal_entry"
        | "idea"
      milestone_status: "pending" | "in_progress" | "completed"
      notification_channel: "email" | "push"
      notification_trigger:
        | "reminder"
        | "plan_ready"
        | "deadline"
        | "daily_digest"
        | "evening_reflection"
      oauth_provider: "google_calendar" | "notion" | "todoist" | "trello"
      planning_horizon: "daily" | "weekly" | "biweekly"
      planning_style: "structured" | "balanced" | "flexible"
      planning_trigger:
        | "initial"
        | "manual"
        | "calendar_change"
        | "task_completed"
        | "task_missed"
        | "daily_refresh"
        | "user_request"
        | "ai_optimization"
        | "preference_change"
        | "scheduled_nightly"
        | "scheduled_weekly"
        | "scheduled_biweekly"
      preference_category:
        | "timing"
        | "energy"
        | "pacing"
        | "communication_style"
        | "goal_approach"
        | "other"
      preference_source:
        | "schedule_adjustment"
        | "brain_dump"
        | "journal_entry"
        | "explicit_statement"
        | "conversation"
      recurrence_frequency: "none" | "daily" | "weekly" | "monthly" | "custom"
      reminder_status: "pending" | "completed" | "snoozed" | "dismissed"
      schedule_item_status: "scheduled" | "completed" | "cancelled" | "missed"
      task_status:
        | "pending"
        | "scheduled"
        | "in_progress"
        | "completed"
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
      agent_output_slot: ["morning", "evening", "night"],
      billing_provider: ["paddle", "stripe"],
      brain_dump_action_status: [
        "pending",
        "auto_applied",
        "confirmed",
        "dismissed",
        "failed",
      ],
      brain_dump_classification: [
        "goal",
        "task",
        "reminder",
        "journal_entry",
        "memory",
        "none",
        "idea",
      ],
      brain_dump_classification_status: ["pending", "completed", "failed"],
      calendar_event_type: [
        "meeting",
        "class",
        "appointment",
        "travel",
        "personal",
        "other",
      ],
      energy_level: ["low", "medium", "high"],
      feature_request_status: ["open", "reviewing", "done"],
      feature_vote_value: ["up", "down"],
      goal_status: ["active", "paused", "completed", "archived"],
      idea_source: ["manual", "brain_dump"],
      idea_status: ["saved", "exploring", "archived", "promoted"],
      integration_source: [
        "manual",
        "google_calendar",
        "notion",
        "todoist",
        "trello",
      ],
      linked_entity_type: [
        "goal",
        "milestone",
        "task",
        "schedule_item",
        "reminder",
        "journal_entry",
        "idea",
      ],
      milestone_status: ["pending", "in_progress", "completed"],
      notification_channel: ["email", "push"],
      notification_trigger: [
        "reminder",
        "plan_ready",
        "deadline",
        "daily_digest",
        "evening_reflection",
      ],
      oauth_provider: ["google_calendar", "notion", "todoist", "trello"],
      planning_horizon: ["daily", "weekly", "biweekly"],
      planning_style: ["structured", "balanced", "flexible"],
      planning_trigger: [
        "initial",
        "manual",
        "calendar_change",
        "task_completed",
        "task_missed",
        "daily_refresh",
        "user_request",
        "ai_optimization",
        "preference_change",
        "scheduled_nightly",
        "scheduled_weekly",
        "scheduled_biweekly",
      ],
      preference_category: [
        "timing",
        "energy",
        "pacing",
        "communication_style",
        "goal_approach",
        "other",
      ],
      preference_source: [
        "schedule_adjustment",
        "brain_dump",
        "journal_entry",
        "explicit_statement",
        "conversation",
      ],
      recurrence_frequency: ["none", "daily", "weekly", "monthly", "custom"],
      reminder_status: ["pending", "completed", "snoozed", "dismissed"],
      schedule_item_status: ["scheduled", "completed", "cancelled", "missed"],
      task_status: [
        "pending",
        "scheduled",
        "in_progress",
        "completed",
        "cancelled",
      ],
    },
  },
} as const
