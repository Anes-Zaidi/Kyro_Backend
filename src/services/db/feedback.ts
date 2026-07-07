import { supabaseAdmin } from "../../lib/supabase";

export type FeatureRequestRow = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  status: "open" | "reviewing" | "done";
  created_at: string | null;
  updated_at: string | null;
};

export type FeatureRequestWithVotes = FeatureRequestRow & {
  upvotes: number;
  downvotes: number;
  user_vote: "up" | "down" | null;
};

export type ProductReviewRow = {
  id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export async function createFeatureRequest(
  userId: string,
  input: { title: string; description?: string | null },
) {
  const { data, error } = await supabaseAdmin
    .from("feature_requests")
    .insert({
      user_id: userId,
      title: input.title,
      description: input.description ?? null,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data as FeatureRequestRow;
}

export async function listFeatureRequestsWithVotes(userId: string) {
  const { data: requests, error } = await supabaseAdmin
    .from("feature_requests")
    .select("*")
    .in("status", ["open", "reviewing"])
    .order("created_at", { ascending: false });

  if (error) throw error;

  const rows = (requests ?? []) as FeatureRequestRow[];
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const { data: votes, error: votesError } = await supabaseAdmin
    .from("feature_request_votes")
    .select("feature_request_id, user_id, vote")
    .in("feature_request_id", ids);

  if (votesError) throw votesError;

  const voteRows = votes ?? [];
  const withVotes = rows.map((row) => {
    const rowVotes = voteRows.filter((v) => v.feature_request_id === row.id);
    const userVote =
      rowVotes.find((v) => v.user_id === userId)?.vote ?? null;
    return {
      ...row,
      upvotes: rowVotes.filter((v) => v.vote === "up").length,
      downvotes: rowVotes.filter((v) => v.vote === "down").length,
      user_vote: userVote as "up" | "down" | null,
    } satisfies FeatureRequestWithVotes;
  });

  return withVotes.sort(
    (a, b) =>
      b.upvotes - b.downvotes - (a.upvotes - a.downvotes) ||
      b.upvotes - a.upvotes ||
      new Date(b.created_at ?? 0).getTime() -
        new Date(a.created_at ?? 0).getTime(),
  );
}

export async function setFeatureRequestVote(
  userId: string,
  featureRequestId: string,
  vote: "up" | "down" | null,
) {
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("feature_request_votes")
    .select("id, vote")
    .eq("feature_request_id", featureRequestId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError) throw fetchError;

  if (vote === null) {
    if (existing) {
      const { error } = await supabaseAdmin
        .from("feature_request_votes")
        .delete()
        .eq("id", existing.id);
      if (error) throw error;
    }
    return null;
  }

  if (existing) {
    if (existing.vote === vote) {
      const { error } = await supabaseAdmin
        .from("feature_request_votes")
        .delete()
        .eq("id", existing.id);
      if (error) throw error;
      return null;
    }

    const { data, error } = await supabaseAdmin
      .from("feature_request_votes")
      .update({ vote })
      .eq("id", existing.id)
      .select("vote")
      .single();
    if (error) throw error;
    return data.vote as "up" | "down";
  }

  const { data, error } = await supabaseAdmin
    .from("feature_request_votes")
    .insert({
      feature_request_id: featureRequestId,
      user_id: userId,
      vote,
    })
    .select("vote")
    .single();

  if (error) throw error;
  return data.vote as "up" | "down";
}

export async function getProductReviewForUser(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("product_reviews")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return (data as ProductReviewRow | null) ?? null;
}

export async function upsertProductReview(
  userId: string,
  input: { rating: number; comment?: string | null },
) {
  const { data, error } = await supabaseAdmin
    .from("product_reviews")
    .upsert(
      {
        user_id: userId,
        rating: input.rating,
        comment: input.comment ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();

  if (error) throw error;
  return data as ProductReviewRow;
}
