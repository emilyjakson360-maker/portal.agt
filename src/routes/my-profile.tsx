import { PageHeader } from "@/components/app/PageHeader";
import { useAccount } from "@/components/app/AccountControls";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Section } from "@/components/app/fields";
import { supabase } from "@/integrations/supabase/client";
import { createFileRoute } from "@tanstack/react-router";
import { LockKeyhole, Mail, Save, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/my-profile")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "My Profile — AIN General Trading LLC" },
      { name: "description", content: "Manage your personal profile and account security." },
    ],
  }),
  component: MyProfilePage,
});

function MyProfilePage() {
  const { user, loading, access } = useAccount();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name : "");
    setPhone(typeof user.user_metadata.phone === "string" ? user.user_metadata.phone : "");
    setJobTitle(typeof user.user_metadata.job_title === "string" ? user.user_metadata.job_title : "");
    setEmail(user.email ?? "");
    setProfileImage(typeof user.user_metadata.profile_image === "string" ? user.user_metadata.profile_image : null);
  }, [user]);

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading profile…</div>;
  if (!user) return <div className="mx-auto max-w-md p-6 text-sm">Please sign in to manage your profile.</div>;

  const initials = (fullName || user.email || "U")
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "U";

  async function selectProfileImage(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Choose a PNG, JPEG or WebP image.");
      return;
    }
    if (file.size > 1024 * 1024) {
      toast.error("Profile images must be 1 MB or smaller.");
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string"
          ? resolve(reader.result)
          : reject(new Error("Could not read the selected image."));
        reader.onerror = () => reject(new Error("Could not read the selected image."));
        reader.readAsDataURL(file);
      });
      setProfileImage(dataUrl);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the profile image.");
    } finally {
      setUploadingImage(false);
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const emailChanged = email.trim() !== (user.email ?? "");
      const { error } = await supabase.auth.updateUser({
        ...(emailChanged ? { email: email.trim() } : {}),
        data: {
          full_name: fullName.trim(),
          phone: phone.trim(),
          job_title: jobTitle.trim(),
          profile_image: profileImage,
        },
      });
      if (error) throw error;
      toast.success(email.trim() !== (user.email ?? "")
        ? "Profile updated. Confirm the new email address from the email link."
        : "Profile updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      toast.error("Password must contain at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setConfirmPassword("");
      toast.success("Password updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update password.");
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-3 py-6 sm:px-6">
      <PageHeader eyebrow="Account" title="My Profile" description="Manage your personal details and account security." />

      <Section title="Profile">
        <form onSubmit={saveProfile} className="space-y-5">
          <div className="flex items-center gap-4 rounded-lg border bg-surface/60 p-4">
            <Avatar className="h-16 w-16 border-2 border-brand/40">
              {profileImage && <AvatarImage src={profileImage} alt={fullName || "Profile"} />}
              <AvatarFallback className="bg-primary text-lg font-semibold text-primary-foreground">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-foreground">{fullName || "Unnamed user"}</p>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
              <Badge variant="outline" className="mt-2">{access?.isOwner ? "Owner" : access?.status === "approved" ? "Approved member" : access?.status ?? "Member"}</Badge>
              <div className="mt-3 flex flex-wrap gap-2">
                <label className="inline-flex min-h-9 cursor-pointer items-center rounded-md border bg-background px-3 text-sm font-medium hover:bg-accent">
                  {uploadingImage ? "Reading…" : profileImage ? "Change photo" : "Add profile photo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    disabled={uploadingImage}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      void selectProfileImage(file);
                    }}
                  />
                </label>
                {profileImage && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setProfileImage(null)}>
                    Remove photo
                  </Button>
                )}
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name" htmlFor="profile-full-name">
              <Input id="profile-full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your full name" />
            </Field>
            <Field label="Job title" htmlFor="profile-job-title">
              <Input id="profile-job-title" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} placeholder="e.g. Accountant" />
            </Field>
            <Field label="Phone number" htmlFor="profile-phone">
              <Input id="profile-phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+971 ..." />
            </Field>
            <Field label="Email address" htmlFor="profile-email" hint="Changing email may require confirmation.">
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="profile-email" type="email" className="pl-9" value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={savingProfile}>
              <Save className="h-4 w-4" /> {savingProfile ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      </Section>

      <Section title="Password">
        <form onSubmit={changePassword} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="New password" htmlFor="profile-password">
              <div className="relative">
                <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="profile-password" type="password" autoComplete="new-password" className="pl-9" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
              </div>
            </Field>
            <Field label="Confirm password" htmlFor="profile-confirm-password">
              <Input id="profile-confirm-password" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="outline" disabled={savingPassword || !password || !confirmPassword}>
              <LockKeyhole className="h-4 w-4" /> {savingPassword ? "Updating…" : "Update password"}
            </Button>
          </div>
        </form>
      </Section>

      <Section title="Account">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border p-4">
          <UserRound className="h-5 w-5 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Account ID</p>
            <p className="break-all font-mono text-xs text-muted-foreground">{user.id}</p>
          </div>
        </div>
      </Section>
    </div>
  );
}
