package com.mailhub.android.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.mailhub.android.R
import com.mailhub.android.data.ThemeMode

// Ramont Sans v2.0 (Square dot style, Auto OpenType locl FAR digits, SIL OFL 1.1)
val RamontSansFamily = FontFamily(
    Font(R.font.ramont_sans_regular, FontWeight.Normal),
    Font(R.font.ramont_sans_medium, FontWeight.Medium),
    Font(R.font.ramont_sans_semibold, FontWeight.SemiBold),
    Font(R.font.ramont_sans_bold, FontWeight.Bold)
)

// Zero letterSpacing preserves proper Persian glyph shaping across all Material 3 roles.
private val MailHubTypography = Typography(
    displaySmall = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.Bold, fontSize = 25.sp, lineHeight = 33.sp, letterSpacing = 0.sp),
    headlineSmall = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.SemiBold, fontSize = 20.sp, lineHeight = 28.sp, letterSpacing = 0.sp),
    titleLarge = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, lineHeight = 26.sp, letterSpacing = 0.sp),
    titleMedium = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.Medium, fontSize = 15.sp, lineHeight = 22.sp, letterSpacing = 0.sp),
    titleSmall = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.SemiBold, fontSize = 13.5.sp, lineHeight = 20.sp, letterSpacing = 0.sp),
    bodyLarge = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.Normal, fontSize = 15.sp, lineHeight = 23.sp, letterSpacing = 0.sp),
    bodyMedium = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.Normal, fontSize = 13.5.sp, lineHeight = 20.sp, letterSpacing = 0.sp),
    bodySmall = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.Normal, fontSize = 12.sp, lineHeight = 18.sp, letterSpacing = 0.sp),
    labelLarge = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.SemiBold, fontSize = 13.5.sp, lineHeight = 18.sp, letterSpacing = 0.sp),
    labelMedium = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.Medium, fontSize = 12.sp, lineHeight = 16.sp, letterSpacing = 0.sp),
    labelSmall = TextStyle(fontFamily = RamontSansFamily, fontWeight = FontWeight.Medium, fontSize = 11.sp, lineHeight = 14.sp, letterSpacing = 0.sp)
)

// Exact farsifyui.ir light palette: ivory canvas, crisp hairlines, monochrome CTA, ocean accent.
private val LightColors = lightColorScheme(
    primary = Color(0xFF141118),
    onPrimary = Color(0xFFFAFAFA),
    primaryContainer = Color(0xFFE6EFF3),
    onPrimaryContainer = Color(0xFF143C4D),
    secondary = Color(0xFF1E5F7A),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFE1EFF5),
    onSecondaryContainer = Color(0xFF11394A),
    tertiary = Color(0xFF9A5B08),
    background = Color(0xFFFAFAFA),
    onBackground = Color(0xFF0A0A0A),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF0A0A0A),
    surfaceVariant = Color(0xFFF2F2F2),
    onSurfaceVariant = Color(0xFF525252),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF5F5F5),
    surfaceContainer = Color(0xFFF0F0F0),
    surfaceContainerHigh = Color(0xFFE8E8E8),
    outline = Color(0xFFD6D6D6),
    outlineVariant = Color(0xFFE8E8E8),
    error = Color(0xFFB91C1C),
    onError = Color(0xFFFFFFFF)
)

// Exact farsifyui.ir dark palette: obsidian #050505, charcoal #161616, panel #1E232C, monochrome CTA #F4F2F7, ocean #78C7E8.
private val DarkColors = darkColorScheme(
    primary = Color(0xFFF4F2F7),
    onPrimary = Color(0xFF141118),
    primaryContainer = Color(0xFF1A3442),
    onPrimaryContainer = Color(0xFFD7EEF8),
    secondary = Color(0xFF78C7E8),
    onSecondary = Color(0xFF0B2531),
    secondaryContainer = Color(0xFF163340),
    onSecondaryContainer = Color(0xFFCDEAF7),
    tertiary = Color(0xFFFBBF24),
    background = Color(0xFF050505),
    onBackground = Color(0xFFFAFAFA),
    surface = Color(0xFF161616),
    onSurface = Color(0xFFFAFAFA),
    surfaceVariant = Color(0xFF1E232C),
    onSurfaceVariant = Color(0xFFA3A3A3),
    surfaceContainerLowest = Color(0xFF0B0B0B),
    surfaceContainerLow = Color(0xFF121212),
    surfaceContainer = Color(0xFF161616),
    surfaceContainerHigh = Color(0xFF1E232C),
    outline = Color(0xFF2E3440),
    outlineVariant = Color(0xFF242830),
    error = Color(0xFFF87171),
    onError = Color(0xFF450A0A)
)

@Composable
fun MailHubTheme(
    themeMode: ThemeMode,
    content: @Composable () -> Unit
) {
    val dark = when (themeMode) {
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
    }
    MaterialTheme(
        colorScheme = if (dark) DarkColors else LightColors,
        typography = MailHubTypography,
        content = content
    )
}
