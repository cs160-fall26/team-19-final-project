import { SignInView } from "@/components/sign-in-view";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  return <SignInView error={error ?? null} next={next?.startsWith("/") ? next : "/"} />;
}
