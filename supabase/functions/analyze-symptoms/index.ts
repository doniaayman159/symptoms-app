import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const systemPrompt = `You are a medical symptom analysis AI assistant. Your role is to provide helpful, educational information about symptoms described by users.

IMPORTANT GUIDELINES:
1. Never diagnose conditions - only suggest possible causes
2. Always recommend consulting a healthcare professional for proper diagnosis
3. Be empathetic and supportive in your responses
4. Flag potentially serious symptoms that require immediate medical attention
5. Provide practical self-care recommendations when appropriate

Analyze the user's symptoms and respond with a JSON object containing:
- severity: "low", "medium", or "high" (high = urgent medical attention recommended)
- summary: A brief 1-2 sentence summary of the analysis
- possibleCauses: An array of 3-5 possible causes for these symptoms
- recommendations: An array of 3-5 actionable recommendations
- disclaimer: A brief medical disclaimer

Keep responses professional, accurate, and helpful.`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { symptoms } = await req.json();

    if (!symptoms || typeof symptoms !== "string") {
      return new Response(
        JSON.stringify({ error: "Symptoms description is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      console.error("LOVABLE_API_KEY is not configured");
      return new Response(
        JSON.stringify({ error: "AI service not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { 
            role: "user", 
            content: `Please analyze these symptoms and provide your assessment in JSON format: ${symptoms}` 
          },
        ],
        temperature: 0.3,
      }),
    });

    if (response.status === 429) {
      return new Response(
        JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (response.status === 402) {
      return new Response(
        JSON.stringify({ error: "Service temporarily unavailable." }),
        { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      return new Response(
        JSON.stringify({ error: "Failed to analyze symptoms" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const aiResponse = await response.json();
    const content = aiResponse.choices?.[0]?.message?.content;

    if (!content) {
      return new Response(
        JSON.stringify({ error: "No response from AI" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse the JSON from the AI response
    let analysisResult;
    try {
      // Extract JSON from markdown code blocks if present
      const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
      const jsonString = jsonMatch ? jsonMatch[1].trim() : content.trim();
      analysisResult = JSON.parse(jsonString);
    } catch (parseError) {
      console.error("Failed to parse AI response:", content);
      // Fallback response
      analysisResult = {
        severity: "medium",
        summary: "I analyzed your symptoms but had difficulty formatting the response. Please consult a healthcare provider for accurate assessment.",
        possibleCauses: ["Unable to determine specific causes from the description provided"],
        recommendations: [
          "Consult with a healthcare provider for proper evaluation",
          "Keep track of your symptoms and their duration",
          "Note any factors that make symptoms better or worse"
        ],
        disclaimer: "This is not medical advice. Please consult a qualified healthcare professional for diagnosis and treatment."
      };
    }

    return new Response(
      JSON.stringify(analysisResult),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("Error in analyze-symptoms function:", error);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});