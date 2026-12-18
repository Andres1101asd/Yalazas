import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Ingredient, Product, RecipeItem } from "@/lib/types";

/** Carta, insumos y recetas: lo que necesitan comandas, inventario y carta. */
export async function loadCatalog() {
  const supabase = await createClient();
  const [products, ingredients, recipe] = await Promise.all([
    supabase.from("products").select("id, name, category, price, active").order("category").order("name"),
    supabase.from("ingredients").select("id, name, unit, stock, min_stock, cost, active").order("name"),
    supabase.from("recipe_items").select("id, product_id, ingredient_id, quantity"),
  ]);
  const error = products.error ?? ingredients.error ?? recipe.error;
  if (error) throw new Error(error.message);
  const ings = ingredients.data as Ingredient[];
  return {
    products: products.data as Product[],
    ingredients: ings,
    ingredientMap: new Map(ings.map((i) => [i.id, i])),
    recipe: recipe.data as RecipeItem[],
  };
}
