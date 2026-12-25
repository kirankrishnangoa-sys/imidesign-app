IMI Design sign-in emails for Supabase (Authentication -> Emails -> Templates)

For each template in Supabase, set the Subject and paste the whole file into the message body (Source / HTML), then Save.

Supabase template      File                      Subject
Confirm signup         1-confirm-signup.html     Confirm your email for IMI Design
Invite user            2-invite-user.html        You're invited to IMI Design
Magic Link             3-magic-link.html         Your IMI Design sign-in link
Change Email Address   4-change-email.html       Confirm your new email for IMI Design
Reset Password         5-reset-password.html     Reset your IMI Design password

Keep {{ .ConfirmationURL }} and {{ .NewEmail }} exactly as they are: Supabase fills them in.
