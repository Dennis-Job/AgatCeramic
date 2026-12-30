import type { PaginatedResponse } from '../../../services/pagination'

export type EmployeeRole = { id: number; name: string; slug: string }

export type Employee = {
  id: number
  name: string
  email: string
  status: 'active' | 'blocked'
  last_login_at: string | null
  roles: EmployeeRole[]
  can_update: boolean
  can_delete: boolean
}

export type EmployeeForm = {
  name: string
  email: string
  password?: string
  password_confirmation?: string
  status: 'active' | 'blocked'
  role_ids: number[]
}

export type EmployeePayload = Omit<EmployeeForm, 'role_ids'> & {
  role_ids?: number[]
}

export type EmployeePage = PaginatedResponse<Employee>
