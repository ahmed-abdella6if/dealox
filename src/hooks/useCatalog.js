import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  fetchBrandBySlug,
  fetchBrands,
  fetchCatalogCounts,
  fetchCategories,
  fetchCategoryBySlug,
  fetchDeals,
  fetchProductBySlug,
  fetchPromotions,
} from '../lib/api';

export const useDeals = (params, options = {}) =>
  useQuery({
    queryKey: ['deals', params],
    queryFn: () => fetchDeals(params),
    placeholderData: keepPreviousData,
    ...options,
  });

export const useProduct = (slug) =>
  useQuery({ queryKey: ['product', slug], queryFn: () => fetchProductBySlug(slug), enabled: !!slug });

export const useBrands = (opts = {}) => useQuery({ queryKey: ['brands', opts], queryFn: () => fetchBrands(opts) });

export const useBrand = (slug) =>
  useQuery({ queryKey: ['brand', slug], queryFn: () => fetchBrandBySlug(slug), enabled: !!slug });

export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: fetchCategories });

export const useCategory = (slug) =>
  useQuery({ queryKey: ['category', slug], queryFn: () => fetchCategoryBySlug(slug), enabled: !!slug });

export const useCatalogCounts = () => useQuery({ queryKey: ['catalog-counts'], queryFn: fetchCatalogCounts });

export const usePromotions = (placement) =>
  useQuery({ queryKey: ['promotions', placement], queryFn: () => fetchPromotions(placement) });
