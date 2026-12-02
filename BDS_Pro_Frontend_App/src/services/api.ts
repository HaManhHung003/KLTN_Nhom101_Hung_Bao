import axios from 'axios';
import { Platform } from 'react-native';

// Địa chỉ IPv4 LAN cho dev cục bộ; khi build/deploy production ưu tiên EXPO_PUBLIC_API_URL
export const LAN_IP = '192.168.1.93';

const ENV_API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

export const BASE_URL =
  ENV_API_URL ||
  Platform.select({
    android: `http://${LAN_IP}:4000/api/v1`,
    ios: `http://${LAN_IP}:4000/api/v1`,
    default: 'http://localhost:4000/api/v1',
  });

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 8000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export default api;
