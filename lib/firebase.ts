import { initializeApp, getApps } from "firebase/app"
import { connectAuthEmulator, getAuth, GoogleAuthProvider, GithubAuthProvider } from "firebase/auth"
import { FIREBASE_PUBLIC_CONFIG } from "@/lib/public-env"

const app = getApps().length === 0 ? initializeApp(FIREBASE_PUBLIC_CONFIG) : getApps()[0]
const auth = getAuth(app)
const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL
if (emulator && typeof window !== "undefined") {
  const url = new URL(emulator)
  const backend = new URL(process.env.NEXT_PUBLIC_BACKEND_URL || "")
  if (process.env.NODE_ENV !== "development" || !FIREBASE_PUBLIC_CONFIG.projectId.startsWith("demo-") ||
      !["localhost", "127.0.0.1"].includes(window.location.hostname) ||
      !["localhost", "127.0.0.1"].includes(backend.hostname) ||
      url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Local Firebase sign-in requires a loopback development server and a demo project.")
  }
  if (!auth.emulatorConfig) connectAuthEmulator(auth, url.origin)
}
const googleProvider = new GoogleAuthProvider()
const githubProvider = new GithubAuthProvider()

export { app, auth, googleProvider, githubProvider }
