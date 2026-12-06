import { useMemo, useState } from 'react';
import { Flag, MessageSquarePlus, MessagesSquare, ThumbsUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { CandidateProfile, ForumTopic } from '../types/civic';

interface PublicForumsViewProps {
  forums: ForumTopic[];
  candidates: CandidateProfile[];
  preselectedCandidateId?: string | null;
  onClearCandidateFilter?: () => void;
  onForumsUpdated: (forums: ForumTopic[]) => void;
}

const CATEGORIES: Array<'All Topics' | ForumTopic['category']> = [
  'All Topics',
  'Governance & Accountability',
  'Agriculture & Food Security',
  'Healthcare & Social Services',
  'Infrastructure & Climate',
  'Education & Labor',
];

export function PublicForumsView({
  forums,
  candidates,
  preselectedCandidateId,
  onClearCandidateFilter,
  onForumsUpdated,
}: PublicForumsViewProps) {
  const { isAuthenticated, user, openAuthModal, apiFetch } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<'All Topics' | ForumTopic['category']>(
    'All Topics'
  );
  const [activeTopicId, setActiveTopicId] = useState<string | null>(forums[0]?.id ?? null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // New topic state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ForumTopic['category']>(
    'Governance & Accountability'
  );
  const [newCandidateId, setNewCandidateId] = useState(preselectedCandidateId || '');
  const [newSummary, setNewSummary] = useState('');
  const [creating, setCreating] = useState(false);

  // Reply state
  const [replyBody, setReplyBody] = useState('');
  const [postingReply, setPostingReply] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const visibleTopics = useMemo(() => {
    return forums.filter((t) => {
      if (preselectedCandidateId && t.candidateId !== preselectedCandidateId) return false;
      if (selectedCategory !== 'All Topics' && t.category !== selectedCategory) return false;
      return true;
    });
  }, [forums, preselectedCandidateId, selectedCategory]);

  const activeTopic = useMemo(
    () => visibleTopics.find((t) => t.id === activeTopicId) ?? visibleTopics[0] ?? null,
    [visibleTopics, activeTopicId]
  );

  const filteredCandidateName = useMemo(
    () => candidates.find((c) => c.id === preselectedCandidateId)?.fullName ?? null,
    [candidates, preselectedCandidateId]
  );

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    setErrorMsg(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ topic: ForumTopic; forums: ForumTopic[] }>('/api/forums', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          category: newCategory,
          candidateId: newCandidateId || undefined,
          summary: newSummary,
        }),
      });
      onForumsUpdated(res.forums);
      setActiveTopicId(res.topic.id);
      setNewTitle('');
      setNewSummary('');
      setShowCreateForm(false);
      setFeedbackMsg('Civic discussion topic published.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create topic.');
    } finally {
      setCreating(false);
    }
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic) return;
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    setErrorMsg(null);
    setPostingReply(true);
    try {
      const res = await apiFetch<{ forums: ForumTopic[] }>(
        `/api/forums/${activeTopic.id}/posts`,
        {
          method: 'POST',
          body: JSON.stringify({ body: replyBody }),
        }
      );
      onForumsUpdated(res.forums);
      setReplyBody('');
      setFeedbackMsg('Comment posted to discussion thread.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setPostingReply(false);
    }
  };

  const handleUpvoteTopic = async (topicId: string) => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    try {
      const res = await apiFetch<{ forums: ForumTopic[] }>(`/api/forums/${topicId}/upvote`, {
        method: 'POST',
      });
      onForumsUpdated(res.forums);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upvote.');
    }
  };

  const handleReportPost = async (topicId: string, postId: string) => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    try {
      const res = await apiFetch<{ forums: ForumTopic[] }>(
        `/api/forums/${topicId}/posts/${postId}/report`,
        { method: 'POST' }
      );
      onForumsUpdated(res.forums);
      setFeedbackMsg('Comment flagged for civic moderation review.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to report post.');
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-slate-200">
        <div>
          <p className="text-xs tracking-widest uppercase text-slate-500 font-medium">
            Public Civic Discourse · Moderated Community Threads
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A] text-balance">
            Philippine Electoral Public Forums
          </h1>
          <p className="mt-3 text-base text-slate-600 max-w-2xl leading-relaxed">
            Debate policy platforms, regional priorities, and public accountability records. Your Privacy & Safety settings let you participate using either your verified name or a pseudonymous Civic ID.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              openAuthModal('signin');
              return;
            }
            setShowCreateForm((v) => !v);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <MessageSquarePlus className="w-4 h-4" />
          New Forum Topic
        </button>
      </div>

      {filteredCandidateName && (
        <div className="p-4 bg-slate-50 border border-slate-200 flex items-center justify-between gap-4 text-sm">
          <span>
            Showing discussions linked to <strong className="text-[#0B1F3A]">{filteredCandidateName}</strong>
          </span>
          {onClearCandidateFilter && (
            <button
              type="button"
              onClick={onClearCandidateFilter}
              className="text-xs font-medium text-[#0B1F3A] hover:underline"
            >
              Show All Forum Topics
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-3.5 border border-rose-300 bg-rose-50 text-rose-900 text-sm">
          {errorMsg}
        </div>
      )}
      {feedbackMsg && (
        <div role="status" className="p-3.5 border border-emerald-300 bg-emerald-50 text-emerald-900 text-sm">
          {feedbackMsg}
        </div>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleCreateTopic}
          className="border border-slate-300 bg-slate-50 p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
              Open a Public Forum Topic
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-slate-600 hover:text-[#0B1F3A]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Policy Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as ForumTopic['category'])}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              >
                {CATEGORIES.filter((c) => c !== 'All Topics').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Related Candidate (Optional)
              </label>
              <select
                value={newCandidateId}
                onChange={(e) => setNewCandidateId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              >
                <option value="">General Electoral Policy</option>
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Topic Question or Headline
            </label>
            <input
              type="text"
              required
              minLength={10}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., How should PhilHealth expand primary laboratory coverage in rural barangays?"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Context & Framing Summary
            </label>
            <textarea
              required
              minLength={15}
              rows={3}
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Provide verified context or policy comparisons to anchor the discussion..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500">
              Posting as:{' '}
              <strong className="text-[#0B1F3A]">
                {user?.privacy.usePseudonymousHandleInForums
                  ? `${user.civicHandle} (Pseudonymous)`
                  : user?.displayName}
              </strong>
            </span>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
            >
              {creating ? 'Publishing...' : 'Publish Topic'}
            </button>
          </div>
        </form>
      )}

      {/* Category Segmented Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-md w-fit">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === cat
                ? 'bg-[#0B1F3A] text-white'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Master-Detail Forum Layout */}
      {visibleTopics.length === 0 ? (
        <div className="p-12 text-center border border-slate-200">
          <p className="font-serif text-xl text-[#0B1F3A]">No forum topics in this filter yet.</p>
          <p className="text-sm text-slate-500 mt-2">
            Start a new civic discussion topic to invite community perspectives.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Topic List */}
          <div className="lg:col-span-5 border border-slate-200 divide-y divide-slate-200 bg-white">
            {visibleTopics.map((topic) => {
              const selected = activeTopic?.id === topic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setActiveTopicId(topic.id)}
                  className={`w-full text-left p-5 transition-colors block ${
                    selected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-[#0B1F3A]">{topic.category}</span>
                    <span className="font-mono tabular-nums">{topic.posts.length} replies</span>
                  </div>
                  <h2 className="mt-1.5 font-serif text-lg font-semibold text-[#0B1F3A] leading-snug">
                    {topic.title}
                  </h2>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{topic.authorDisplay}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{topic.upvotes} endorsements</span>
                    {topic.candidateName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{topic.candidateName}</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Active Thread */}
          {activeTopic && (
            <div className="lg:col-span-7 border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
              <div className="pb-6 border-b border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {activeTopic.category}
                    {activeTopic.candidateName ? ` · ${activeTopic.candidateName}` : ''}
                  </span>
                  <span className="font-mono tabular-nums">
                    Opened {new Date(activeTopic.createdAt).toLocaleDateString()}
                  </span>
                </div>

                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B1F3A] leading-tight text-balance">
                  {activeTopic.title}
                </h2>

                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                  {activeTopic.summary}
                </p>

                <div className="pt-2 flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-500">
                    Initiated by <strong className="text-[#0B1F3A]">{activeTopic.authorDisplay}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleUpvoteTopic(activeTopic.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 hover:border-[#0B1F3A] text-[#0B1F3A] rounded-md transition-colors"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Endorse Topic ({activeTopic.upvotes})
                  </button>
                </div>
              </div>

              {/* Replies */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                  <MessagesSquare className="w-4 h-4" />
                  <span>Community Responses ({activeTopic.posts.length})</span>
                </div>

                {activeTopic.posts.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">
                    No responses yet. Share a respectful, evidence-grounded viewpoint below.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                    {activeTopic.posts.map((post) => (
                      <div key={post.id} className="py-5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <div>
                            <span className="font-semibold text-[#0B1F3A]">
                              {post.authorDisplay}
                            </span>
                            <span className="mx-1.5">·</span>
                            <span>
                              {post.authorRole === 'gatherer'
                                ? 'Verified Gatherer'
                                : post.authorRole === 'reviewer'
                                ? 'Editorial Reviewer'
                                : 'Citizen Voter'}
                            </span>
                            {post.isPseudonymous && (
                              <>
                                <span className="mx-1.5">·</span>
                                <span>Private Handle</span>
                              </>
                            )}
                          </div>
                          <span className="font-mono tabular-nums">
                            {new Date(post.createdAt).toLocaleDateString()}
                          </span>
                        </div>

                        <p className="text-sm text-slate-800 leading-relaxed">{post.body}</p>

                        <div className="pt-1 flex items-center justify-between text-xs text-slate-500">
                          <span className="font-mono tabular-nums">
                            {post.upvotes} helpful votes
                          </span>
                          <button
                            type="button"
                            onClick={() => handleReportPost(activeTopic.id, post.id)}
                            className="inline-flex items-center gap-1 hover:text-rose-800 transition-colors"
                          >
                            <Flag className="w-3 h-3" />
                            Flag Safety Issue{post.reportCount > 0 ? ` (${post.reportCount})` : ''}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reply Composer */}
              <form onSubmit={handlePostReply} className="space-y-3 pt-2">
                <label htmlFor="forum-reply-input" className="block text-xs font-medium text-slate-700">
                  {isAuthenticated
                    ? `Contribute as ${
                        user?.privacy.usePseudonymousHandleInForums
                          ? user.civicHandle
                          : user?.displayName
                      }`
                    : 'Sign in to contribute to this civic forum'}
                </label>
                <textarea
                  id="forum-reply-input"
                  rows={3}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Share your perspective, local observation, or cited question..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={postingReply || (!isAuthenticated && false)}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
                  >
                    {isAuthenticated
                      ? postingReply
                        ? 'Posting...'
                        : 'Post Response'
                      : 'Sign In to Post'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
