import pool from "@/app/config/db";
import { NextResponse } from "next/server";
import { verifyToken } from "@/app/middleware/verifyToken";

// export async function GET() {
//     try {
//         const res = await pool.query("SELECT * FROM users");
//         return NextResponse.json({
//             success: true,
//             data: res.rows
//         });
//     } catch (error) {
//         console.error("Error fetching users:", error);
//         return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
//     }
// }

export async function GET(req) {
  try {
    verifyToken(req);
    const { searchParams } = new URL(req.url);

    const page = parseInt(searchParams.get("page")) || 1;
    const limit = parseInt(searchParams.get("limit")) || 5;
    const search = searchParams.get("search") || "";
    const sort = searchParams.get("sort") || "id";

    const offset = (page - 1) * limit;

    const result = await pool.query(
      `SELECT * FROM users
       WHERE name ILIKE $1
       ORDER BY ${sort}
       LIMIT $2 OFFSET $3`,
      [`%${search}%`, limit, offset]
    );

    const totalElements = await pool.query(`SELECT * FROM users`)
    console.log(totalElements.rows.length);
    
    return NextResponse.json({
      success: true,
      data: result.rows,
      totalElements: totalElements.rows.length,
      total: result.rowCount,
      page,
      limit,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      message: error.message,
    });
  }
}
    
export async function POST(request) {
    try {
        verifyToken(request);
        const body = await request.json();
        const {name,email,age} = body;
        console.log(name,email,age);
        
        const res = await pool.query("INSERT INTO users (name, email, age) VALUES ($1, $2, $3) RETURNING *", [name, email, age]);
        console.log(res);
        
        return NextResponse.json({
            success: true,
            data: res.rows
        });
    } catch (error) {
        console.error("Error creating user:", error);
        
        // Handle duplicate email (Postgres unique constraint violation)
        if (error.code === '23505') {
            return NextResponse.json({ 
                success: false,
                error: error.detail 
            }, { status: 400 });
        }

        return NextResponse.json({ 
            success: false,
            error: "Failed to create user" 
        }, { status: 500 });
    }
}

export async function PUT(request) {
  try {
    verifyToken(request);
    const body = await request.json();
    const { id, name } = body;

    await pool.query(
      "UPDATE users SET name = $1 WHERE id = $2",
      [name, id]
    );

    return NextResponse.json({
      success: true,
      message: "User updated",
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      message: error.message,
    });
  }
}

export async function DELETE(request) {
  try {
    verifyToken(request);
    const body = await request.json();
    const { id } = body;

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