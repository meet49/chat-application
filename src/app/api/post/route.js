import pool from "@/app/config/db";
import { NextResponse } from "next/server";

export async function GET() {
  const result = await pool.query(`
    SELECT users.name, posts.title
    FROM users
    JOIN posts ON users.id = posts.user_id
  `);

  return NextResponse.json(result.rows);
}