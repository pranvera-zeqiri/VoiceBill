import { Feather } from '@expo/vector-icons';
import React from 'react';

export type FeatherName = React.ComponentProps<typeof Feather>['name'];

export type InvoiceStatus = 'draft' | 'pending' | 'paid' | 'overdue';
export type InvoiceCurrency = 'EUR' | 'ALL' | 'USD';
export type InvoiceLanguage = 'sq' | 'en';

export interface InvoiceItem {
  id: string;
  title: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  needsConfirm?: boolean;
}

export interface Invoice {
  id: string;
  number: string; // "0047"
  currency: InvoiceCurrency;
  customerId: string;
  customerName?: string;
  title: string;
  date: string; // YYYY-MM-DD
  createdAt?: string;
  dueDate: string; // YYYY-MM-DD
  status: InvoiceStatus;
  items: InvoiceItem[];
  vatRate: number; // 0, 8, 18
  fromVoice?: boolean;
  audioSeconds?: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  since: string; // YYYY-MM-DD
  avgPayDays: number;
}

export interface User {
  fullName: string;
  businessName: string;
  profession: string;
  email: string;
  businessEmail: string;
  phone: string;
  address: string;
  city: string;
  taxId: string;
  bankName: string;
  iban: string;
  invoicePrefix: string;
  currency: InvoiceCurrency;
  invoiceLanguage: InvoiceLanguage;
}

export interface Settings {
  notifications: boolean;
  autoReminders: boolean;
  autoVat: boolean;
  vatRate: number;
}