import SwiftUI

struct ImpersonationBanner: View {
    @ObservedObject var authStore = AuthStore.shared

    var body: some View {
        if authStore.isImpersonating {
            HStack(spacing: 12) {
                Image(systemName: "eye.fill")
                    .foregroundColor(.white)

                VStack(alignment: .leading, spacing: 2) {
                    Text("Viewing as")
                        .font(.caption)
                        .foregroundColor(.white.opacity(0.8))
                    Text(authStore.user?.full_name ?? "User")
                        .font(.subheadline)
                        .fontWeight(.bold)
                        .foregroundColor(.white)
                }

                Spacer()

                Button {
                    authStore.exitImpersonation()
                } label: {
                    Text("Exit")
                        .font(.subheadline)
                        .fontWeight(.semibold)
                        .foregroundColor(.orange)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 6)
                        .background(Color.white)
                        .cornerRadius(6)
                }
            }
            .padding(.horizontal)
            .padding(.vertical, 8)
            .background(Color.orange)
        }
    }
}
