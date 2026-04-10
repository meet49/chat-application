import pool from "@/app/config/db";
import { NextResponse } from "next/server";

export async function GET(req, { params }) {
  try {
    console.log(params, "params");

    const { id } = await params;
    console.log(id, " id");


    const result = await pool.query(
      "SELECT * FROM users WHERE id = $1",
      [id]
    );

    return NextResponse.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      message: error.message,
    });
  }
}

export async function DELETE(req, { params }) {
  try {
    const { id } = await params;

    await pool.query(
      "DELETE FROM users WHERE id = $1",
      [id]
    );

    return NextResponse.json({
      success: true,
      message: "User deleted",
    });

  } catch (error) {
    return NextResponse.json({
      success: false,
      message: error.message,
    });
  }
}