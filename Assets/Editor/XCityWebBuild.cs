using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace XCity.EditorTools
{
    public static class WebBuild
    {
        private const string OutputOption = "-xcityWebOutput";

        [MenuItem("XCity/Export WebGL")]
        public static void Export()
        {
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.WebGL)
                throw new BuildFailedException("Select the WebGL build target before exporting XCity.");

            string output = GetOutputPath(Environment.GetCommandLineArgs());
            string[] scenes = EditorBuildSettings.scenes.Where(scene => scene.enabled).Select(scene => scene.path).ToArray();
            if (scenes.Length == 0) throw new BuildFailedException("No enabled scenes found in the build settings.");

            BuildReport report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = scenes,
                locationPathName = output,
                target = BuildTarget.WebGL,
                options = BuildOptions.StrictMode
            });

            if (report.summary.result != BuildResult.Succeeded || !File.Exists(Path.Combine(output, "index.html")))
                throw new BuildFailedException($"XCity WebGL export failed ({report.summary.result}).");

            Debug.Log($"XCity WebGL export ready at {output}");
        }

        private static string GetOutputPath(string[] args)
        {
            int flag = Array.IndexOf(args, OutputOption);
            if (flag == -1) return Path.GetFullPath(Path.Combine(Application.dataPath, "..", "build", "WebGL"));
            if (flag + 1 >= args.Length || args[flag + 1].StartsWith("-", StringComparison.Ordinal))
                throw new BuildFailedException($"Missing directory after {OutputOption}.");

            return Path.GetFullPath(args[flag + 1]);
        }
    }
}
