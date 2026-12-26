import { z } from "zod";

const email = z
  .string()
  .trim()
  .min(1, "Informe seu e-mail.")
  .pipe(z.email("Informe um e-mail válido."));

const newPassword = z
  .string()
  .min(8, "A senha precisa ter pelo menos 8 caracteres.")
  .max(72, "A senha pode ter no máximo 72 caracteres.")
  .refine((value) => /\p{L}/u.test(value) && /\d/.test(value), {
    message: "A senha precisa ter letras e números.",
  });

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Informe sua senha."),
});

export const signUpSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Informe seu nome.")
    .max(80, "O nome pode ter no máximo 80 caracteres."),
  email,
  password: newPassword,
  termsAccepted: z.literal(true, { error: "Aceite os termos para continuar." }),
});

export const forgotPasswordSchema = z.object({ email });

export const updatePreferencesSchema = z.object({
  theme: z.enum(["claro", "escuro"], { error: "Tema inválido." }),
  large_text: z.boolean(),
  high_contrast: z.boolean(),
});

const passwordPair = z.object({
  password: newPassword,
  confirmPassword: z.string().min(1, "Repita a nova senha."),
});
const passwordsMatch = {
  check: (data: { password: string; confirmPassword: string }) => data.password === data.confirmPassword,
  params: { message: "As senhas não coincidem.", path: ["confirmPassword"] },
};

export const resetPasswordSchema = passwordPair.refine(passwordsMatch.check, passwordsMatch.params);

/** Troca com a sessão aberta: exige a senha atual, para que sessão roubada não vire conta roubada. */
export const changePasswordSchema = passwordPair
  .extend({ currentPassword: z.string().min(1, "Informe sua senha atual.") })
  .refine(passwordsMatch.check, passwordsMatch.params);

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
