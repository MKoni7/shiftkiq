import SwiftUI

// MARK: - Main Feed View

struct NewsFeedView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var posts: [NewsPost] = []
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var showCreateSheet = false
    @State private var editingPost: NewsPost?

    // Create/edit form state
    @State private var formTitle = ""
    @State private var formPostBody = ""
    @State private var formIsPinned = false
    @State private var formCommentsDisabled = false
    @State private var isSaving = false

    private var canManage: Bool {
        let role = authStore.user?.role
        return role == .manager || role == .owner
    }

    var body: some View {
        NavigationStack {
            Group {
                if isLoading && posts.isEmpty {
                    LoadingView()
                } else if posts.isEmpty {
                    EmptyStateView(
                        icon: "newspaper",
                        title: "No News Yet",
                        message: canManage
                            ? "Create your first post to share updates with your team."
                            : "No news posts have been published yet."
                    )
                } else {
                    List {
                        ForEach(posts) { post in
                            NavigationLink {
                                NewsPostDetailView(
                                    post: post,
                                    canManage: canManage,
                                    onDeleted: {
                                        posts.removeAll { $0.id == post.id }
                                    },
                                    onUpdated: { updated in
                                        if let idx = posts.firstIndex(where: { $0.id == updated.id }) {
                                            posts[idx] = updated
                                        }
                                    }
                                )
                            } label: {
                                NewsPostRow(post: post)
                            }
                            .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                if canManage {
                                    Button(role: .destructive) {
                                        Task { await deletePost(post) }
                                    } label: {
                                        Label("Delete", systemImage: "trash")
                                    }
                                    Button {
                                        prepareEdit(post)
                                    } label: {
                                        Label("Edit", systemImage: "pencil")
                                    }
                                    .tint(.blue)
                                }
                            }
                        }
                    }
                    .listStyle(.plain)
                }
            }
            .navigationTitle("News Feed")
            .toolbar {
                if canManage {
                    ToolbarItem(placement: .primaryAction) {
                        Button {
                            prepareCreate()
                        } label: {
                            Image(systemName: "plus")
                        }
                    }
                }
            }
            .alert("Error", isPresented: .constant(errorMessage != nil), actions: {
                Button("OK") { errorMessage = nil }
            }, message: {
                Text(errorMessage ?? "")
            })
            .refreshable { await loadPosts() }
            .task { await loadPosts() }
            .sheet(isPresented: $showCreateSheet) {
                NewsPostFormSheet(
                    isEditing: editingPost != nil,
                    formTitle: $formTitle,
                    formPostBody: $formPostBody,
                    formIsPinned: $formIsPinned,
                    formCommentsDisabled: $formCommentsDisabled,
                    isSaving: isSaving
                ) {
                    Task {
                        if let post = editingPost {
                            await updatePost(post)
                        } else {
                            await createPost()
                        }
                    }
                }
            }
        }
    }

    // MARK: - Helpers

    private func loadPosts() async {
        isLoading = posts.isEmpty
        do {
            posts = try await NewsAPI.list()
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func prepareCreate() {
        editingPost = nil
        formTitle = ""
        formPostBody = ""
        formIsPinned = false
        formCommentsDisabled = false
        showCreateSheet = true
    }

    private func prepareEdit(_ post: NewsPost) {
        editingPost = post
        formTitle = post.title
        formPostBody = post.body
        formIsPinned = post.is_pinned
        formCommentsDisabled = post.comments_disabled ?? false
        showCreateSheet = true
    }

    private func createPost() async {
        isSaving = true
        do {
            let newPost = try await NewsAPI.create(
                title: formTitle,
                body: formPostBody,
                isPinned: formIsPinned,
                commentsDisabled: formCommentsDisabled
            )
            if formIsPinned {
                posts.insert(newPost, at: 0)
            } else {
                let insertAt = posts.firstIndex(where: { !$0.is_pinned }) ?? posts.endIndex
                posts.insert(newPost, at: insertAt)
            }
            showCreateSheet = false
        } catch {
            errorMessage = error.localizedDescription
        }
        isSaving = false
    }

    private func updatePost(_ post: NewsPost) async {
        isSaving = true
        do {
            let updated = try await NewsAPI.update(
                id: post.id,
                title: formTitle,
                body: formPostBody,
                isPinned: formIsPinned,
                commentsDisabled: formCommentsDisabled
            )
            if let idx = posts.firstIndex(where: { $0.id == updated.id }) {
                posts[idx] = updated
            }
            showCreateSheet = false
        } catch {
            errorMessage = error.localizedDescription
        }
        isSaving = false
    }

    private func deletePost(_ post: NewsPost) async {
        do {
            try await NewsAPI.delete(id: post.id)
            posts.removeAll { $0.id == post.id }
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// MARK: - Post Row

struct NewsPostRow: View {
    let post: NewsPost

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                if post.is_pinned {
                    Image(systemName: "pin.fill")
                        .font(.caption2)
                        .foregroundColor(.orange)
                }
                Text(post.title)
                    .font(.subheadline)
                    .fontWeight(.semibold)
                    .lineLimit(1)
                Spacer()
                if let count = post.comment_count, count > 0 {
                    Label("\(count)", systemImage: "bubble.right")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                }
            }
            Text(post.body)
                .font(.caption)
                .foregroundColor(.secondary)
                .lineLimit(2)
            Text("\(post.author_name) · \(DateHelper.formatAPIDate(String(post.created_at.prefix(10))))")
                .font(.caption2)
                .foregroundColor(.secondary)
        }
        .padding(.vertical, 4)
    }
}

// MARK: - Post Detail View

struct NewsPostDetailView: View {
    let post: NewsPost
    let canManage: Bool
    let onDeleted: () -> Void
    let onUpdated: (NewsPost) -> Void

    @ObservedObject var authStore = AuthStore.shared
    @State private var comments: [NewsComment] = []
    @State private var isLoadingComments = false
    @State private var newCommentText = ""
    @State private var isSubmittingComment = false
    @State private var errorMessage: String?

    private var commentsDisabled: Bool { post.comments_disabled ?? false }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                // Post header & body
                VStack(alignment: .leading, spacing: 10) {
                    if post.is_pinned {
                        Label("Pinned", systemImage: "pin.fill")
                            .font(.caption)
                            .foregroundColor(.orange)
                    }
                    Text(post.title)
                        .font(.title3)
                        .fontWeight(.bold)
                    Text("\(post.author_name) · \(DateHelper.formatAPIDate(String(post.created_at.prefix(10))))")
                        .font(.caption)
                        .foregroundColor(.secondary)
                    Divider()
                    Text(post.body)
                        .font(.body)
                }
                .padding(.horizontal)

                // Comments section
                if !commentsDisabled {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: "Comments (\(comments.count))")
                            .padding(.horizontal)

                        if isLoadingComments {
                            ProgressView().frame(maxWidth: .infinity)
                        } else if comments.isEmpty {
                            Text("No comments yet. Be the first!")
                                .font(.caption)
                                .foregroundColor(.secondary)
                                .padding(.horizontal)
                        } else {
                            ForEach(comments) { comment in
                                NewsCommentRow(
                                    comment: comment,
                                    canDelete: canManage || comment.author_id == authStore.user?.id
                                ) {
                                    Task { await deleteComment(comment) }
                                }
                                .padding(.horizontal)
                            }
                        }

                        // Comment input
                        HStack(spacing: 10) {
                            TextField("Add a comment…", text: $newCommentText, axis: .vertical)
                                .textFieldStyle(.roundedBorder)
                                .lineLimit(1...4)
                            Button {
                                Task { await submitComment() }
                            } label: {
                                if isSubmittingComment {
                                    ProgressView().frame(width: 32, height: 32)
                                } else {
                                    Image(systemName: "paperplane.fill")
                                        .foregroundColor(
                                            newCommentText.trimmingCharacters(in: .whitespaces).isEmpty
                                                ? .secondary : .brand
                                        )
                                }
                            }
                            .disabled(
                                newCommentText.trimmingCharacters(in: .whitespaces).isEmpty || isSubmittingComment
                            )
                        }
                        .padding(.horizontal)
                    }
                } else {
                    Text("Comments are disabled for this post.")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .padding(.horizontal)
                }
            }
            .padding(.vertical)
        }
        .navigationTitle("Post")
        .navigationBarTitleDisplayMode(.inline)
        .alert("Error", isPresented: .constant(errorMessage != nil), actions: {
            Button("OK") { errorMessage = nil }
        }, message: {
            Text(errorMessage ?? "")
        })
        .task { await loadComments() }
    }

    private func loadComments() async {
        guard !commentsDisabled else { return }
        isLoadingComments = true
        do {
            comments = try await NewsAPI.listComments(postId: post.id)
        } catch {
            // non-fatal
        }
        isLoadingComments = false
    }

    private func submitComment() async {
        let text = newCommentText.trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else { return }
        isSubmittingComment = true
        do {
            let comment = try await NewsAPI.addComment(postId: post.id, body: text)
            comments.append(comment)
            newCommentText = ""
        } catch {
            errorMessage = error.localizedDescription
        }
        isSubmittingComment = false
    }

    private func deleteComment(_ comment: NewsComment) async {
        do {
            try await NewsAPI.deleteComment(postId: post.id, commentId: comment.id)
            comments.removeAll { $0.id == comment.id }
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// MARK: - Comment Row

struct NewsCommentRow: View {
    let comment: NewsComment
    let canDelete: Bool
    let onDelete: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(comment.author_name)
                    .font(.caption)
                    .fontWeight(.semibold)
                Text("·")
                    .font(.caption2)
                    .foregroundColor(.secondary)
                Text(DateHelper.formatAPIDate(String(comment.created_at.prefix(10))))
                    .font(.caption2)
                    .foregroundColor(.secondary)
                Spacer()
                if canDelete {
                    Button(role: .destructive) {
                        onDelete()
                    } label: {
                        Image(systemName: "trash")
                            .font(.caption)
                            .foregroundColor(.red.opacity(0.7))
                    }
                    .buttonStyle(.borderless)
                }
            }
            Text(comment.body)
                .font(.subheadline)
        }
        .padding(10)
        .background(Color(.systemGray6))
        .cornerRadius(8)
    }
}

// MARK: - Create / Edit Form Sheet

struct NewsPostFormSheet: View {
    let isEditing: Bool
    @Binding var formTitle: String
    @Binding var formPostBody: String
    @Binding var formIsPinned: Bool
    @Binding var formCommentsDisabled: Bool
    let isSaving: Bool
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Post") {
                    TextField("Title", text: $formTitle)
                    ZStack(alignment: .topLeading) {
                        if formPostBody.isEmpty {
                            Text("Write your post here…")
                                .foregroundColor(Color(.placeholderText))
                                .padding(.top, 8)
                                .padding(.leading, 4)
                        }
                        TextEditor(text: $formPostBody)
                            .frame(minHeight: 120)
                    }
                }
                Section("Options") {
                    Toggle("Pin to top", isOn: $formIsPinned)
                    Toggle("Disable comments", isOn: $formCommentsDisabled)
                }
            }
            .navigationTitle(isEditing ? "Edit Post" : "New Post")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button {
                        onSubmit()
                        dismiss()
                    } label: {
                        if isSaving {
                            ProgressView()
                        } else {
                            Text("Save")
                        }
                    }
                    .disabled(formTitle.isEmpty || formPostBody.isEmpty || isSaving)
                }
            }
        }
    }
}
