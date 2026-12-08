import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError } from '../../../services/apiError'
import { useAuthStore } from '../../../stores/auth'

function normalizeLoginEmail(email: string): string {
  return email.trim().replace(/[A-Z]/g, (letter) => letter.toLowerCase())
}

export function useProfileEditor() {
  const auth = useAuthStore()
  const router = useRouter()
  const name = ref(auth.user?.name ?? '')
  const email = ref(auth.user?.email ?? '')
  const password = ref('')
  const passwordConfirmation = ref('')
  const currentPassword = ref('')
  const currentPasswordError = ref('')
  const error = ref('')
  const success = ref('')
  const isSubmitting = ref(false)
  const normalizedEmail = computed(() => normalizeLoginEmail(email.value))
  const emailChanged = computed(
    () => normalizedEmail.value !== normalizeLoginEmail(auth.user?.email ?? ''),
  )
  const confirmationRequired = computed(
    () => emailChanged.value || Boolean(password.value),
  )

  watch(confirmationRequired, (required) => {
    if (required) return
    currentPassword.value = ''
    currentPasswordError.value = ''
  })

  async function submit(): Promise<void> {
    if (isSubmitting.value) return
    error.value = ''
    currentPasswordError.value = ''
    success.value = ''
    isSubmitting.value = true
    const passwordChanged = Boolean(password.value)

    try {
      await auth.updateProfile({
        name: name.value,
        ...(emailChanged.value ? { email: normalizedEmail.value } : {}),
        ...(confirmationRequired.value
          ? { current_password: currentPassword.value }
          : {}),
        ...(passwordChanged
          ? {
              password: password.value,
              password_confirmation: passwordConfirmation.value,
            }
          : {}),
      })
      if (passwordChanged) {
        password.value = ''
        passwordConfirmation.value = ''
        await router.replace({
          name: 'login',
          query: { password_changed: '1' },
        })
        return
      }
      email.value = auth.user?.email ?? email.value
      success.value = 'Профиль сохранён.'
    } catch (reason) {
      const passwordError =
        reason instanceof ApiError
          ? reason.details.current_password?.[0]
          : undefined
      if (passwordError) {
        currentPasswordError.value = passwordError
        return
      }
      error.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось сохранить профиль.'
    } finally {
      currentPassword.value = ''
      isSubmitting.value = false
    }
  }

  return {
    name,
    email,
    password,
    passwordConfirmation,
    currentPassword,
    currentPasswordError,
    confirmationRequired,
    error,
    success,
    isSubmitting,
    submit,
  }
}
