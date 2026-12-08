<script setup lang="ts">
import { watch } from 'vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import AdminWorkspace from '../../../components/shared/AdminWorkspace.vue'
import PageHeader from '../../../components/shared/PageHeader.vue'
import { useProfileEditor } from '../composables/useProfileEditor'

const {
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
} = useProfileEditor()

watch(
  currentPasswordError,
  (message) => {
    if (message) document.getElementById('profile-current-password')?.focus()
  },
  { flush: 'post' },
)
</script>

<template>
  <AdminWorkspace mode="form">
    <PageHeader
      class="mb-7"
      eyebrow="Учётная запись"
      title="Мой профиль"
      description="Изменяйте только свои имя, email и пароль."
    />
    <form @submit.prevent="submit">
      <UiCard aria-labelledby="profile-form-title">
        <template #header>
          <div>
            <h2 id="profile-form-title" class="font-semibold text-gray-500">
              Данные профиля
            </h2>
            <p class="mt-1 text-sm text-gray-500">
              Имя, email и пароль для входа в админ-панель.
            </p>
          </div>
        </template>
        <UiNotification v-if="error">{{ error }}</UiNotification>
        <UiNotification v-if="success" tone="success" live="polite">{{
          success
        }}</UiNotification>
        <div class="grid gap-4">
          <UiField label="Имя" required
            ><UiInput
              v-model="name"
              class="mt-1.5 w-full font-normal"
              required
              :disabled="isSubmitting"
          /></UiField>
          <UiField label="Email" required
            ><UiInput
              v-model="email"
              class="mt-1.5 w-full font-normal"
              type="email"
              required
              :disabled="isSubmitting"
          /></UiField>
          <section
            class="border-t border-gray-100 pt-5"
            aria-labelledby="profile-password-title"
          >
            <h2
              id="profile-password-title"
              class="text-base font-semibold text-gray-500"
            >
              Смена пароля
            </h2>
            <p class="mt-1 text-sm text-gray-500">
              Оставьте поля пустыми, если менять пароль не нужно.
            </p>
            <div class="mt-4 grid gap-4 sm:grid-cols-2">
              <UiField label="Новый пароль"
                ><UiInput
                  v-model="password"
                  class="mt-1.5 w-full font-normal"
                  type="password"
                  autocomplete="new-password"
                  minlength="12"
                  :disabled="isSubmitting"
              /></UiField>
              <UiField label="Подтверждение"
                ><UiInput
                  v-model="passwordConfirmation"
                  class="mt-1.5 w-full font-normal"
                  type="password"
                  autocomplete="new-password"
                  minlength="12"
                  :required="Boolean(password)"
                  :disabled="isSubmitting"
              /></UiField>
            </div>
          </section>
          <div v-if="confirmationRequired">
            <UiField
              label="Текущий пароль"
              :error="currentPasswordError"
              required
            >
              <UiInput
                id="profile-current-password"
                v-model="currentPassword"
                class="mt-1.5 w-full font-normal"
                type="password"
                name="current_password"
                autocomplete="current-password"
                aria-describedby="profile-current-password-help"
                :aria-invalid="currentPasswordError ? 'true' : undefined"
                required
                :disabled="isSubmitting"
                @update:model-value="currentPasswordError = ''"
              />
            </UiField>
            <p
              id="profile-current-password-help"
              class="mt-1 text-sm text-gray-500"
            >
              Подтвердите смену email или пароля.
            </p>
          </div>
        </div>
        <div class="mt-6 flex justify-end">
          <UiButton
            type="submit"
            :loading="isSubmitting"
            :disabled="isSubmitting"
            >{{ isSubmitting ? 'Сохранение…' : 'Сохранить' }}</UiButton
          >
        </div>
      </UiCard>
    </form>
  </AdminWorkspace>
</template>
